import assert from "node:assert/strict";
import { test } from "node:test";
import { installedVersion } from "./deploy-permit.mjs";
import { attemptOf, ciRun, fake, hold, releaseRun, SHA, SKIPPED, steps } from "./release-fake.mjs";
import { deploymentState, dropClaim, observe, PLANS, settleClaim } from "./release-state.mjs";

const REQUEST = "0123456789abcdef0123456789abcdef";
const LIVE = SHA.slice(0, 7);
const MIGRATION = " d1 migrations ";
const WORKER = "jsonc deploy --env ";
const noWait = async () => {};
const passed = (environment) => attemptOf("success", steps(environment));
const dev = { environment: "development", sha: SHA, request: "10-2", id: 10, attempt: 2 };
const prod = { environment: "production", sha: SHA, request: REQUEST, id: 21, attempt: 1 };

/** Klaim yang tertinggal, lalu usaha melepasnya. */
async function settle(environment, change, claim = {}) {
  const github = fake(change);
  const request = environment === "production" ? REQUEST : "10-2";
  if (claim) hold(github.state, environment, claim.request ?? request, claim);
  const options = { fetchHealth: github.fetchHealth(environment), wait: noWait };
  const result = await settleClaim(github.client, environment, SHA, options);
  return {
    ...result,
    ...github,
    outcome: result.state,
    isHeld: Object.keys(github.state.refs).length === 1,
  };
}

test("run aktif: rerun lama di luar 100 run terbaru terlihat di setiap status", () => {
  const old = (status) => ({ ...ciRun(SKIPPED, attemptOf(null, [], status)), id: 1 });
  const newer = Array.from({ length: 163 }, (_, index) => ({ ...ciRun(SKIPPED), id: 200 - index }));
  const active = (runs, change) => fake({ runs, ...change }).client.activeRuns(PLANS.development);
  assert.deepEqual(active(newer), []);
  for (const status of ["requested", "pending", "waiting", "queued", "in_progress"]) {
    assert.deepEqual(active([...newer, old(status)]), ["1"], status);
    // Satu status yang tidak terbaca berarti belum tahu, bukan kosong.
    assert.equal(active(newer, { unreadable: status }), null, status);
  }
});

test("percobaan: yang belum ada ditunggu, dan yang sudah diganti percobaan lain ditolak", () => {
  const at = (...attempts) => observe(fake({ runs: [ciRun(...attempts)] }).client, dev);
  assert.equal(at(SKIPPED), null);
  assert.equal(at(SKIPPED, passed("development")).job.conclusion, "success");
  // Rerun job lain menyalin "success" ke percobaan 3; hasil itu bukan milik permintaan ini.
  assert.throws(() => at(SKIPPED, passed("development"), passed("development")), /sudah diulang/);
});

test("percobaan: commit, permintaan, workflow, branch, dan pemicunya harus tepat", () => {
  const run = releaseRun(21, REQUEST, passed("production"));
  assert.ok(observe(fake({ runs: [run] }).client, prod));
  for (const change of [
    { title: `Rilis production ${"b".repeat(40)} [${REQUEST}]` },
    { title: `Rilis production ${SHA} [lain]` },
    { file: "ci.yml" },
    { branch: "development" },
    { event: "push" },
  ])
    assert.throws(
      () => observe(fake({ runs: [{ ...run, ...change }] }).client, prod),
      /bukan pemasangan/,
    );
  const other = { ...ciRun(SKIPPED, passed("development")), sha: "b".repeat(40) };
  assert.throws(() => observe(fake({ runs: [other] }).client, dev), /bukan pemasangan/);
});

test("percobaan: job yang mengaku dari percobaan lain ditolak", () => {
  const attempt = passed("development");
  attempt.job.run_attempt = 1;
  const { client } = fake({ runs: [ciRun(SKIPPED, attempt)] });
  assert.throws(() => observe(client, dev), /bukan dari percobaan 2/);
});

test("keadaan pemasangan: hanya yang terbukti dianggap pasti", () => {
  const state = (failed, result) =>
    deploymentState(attemptOf("failure", steps("production", failed, result)).job);
  assert.equal(deploymentState(passed("production").job), "installed");
  assert.equal(deploymentState(SKIPPED.job), "untouched");
  assert.equal(state("pnpm build"), "untouched");
  assert.equal(state("smoke:web"), "installed");
  for (const step of [MIGRATION, WORKER])
    for (const result of ["failure", "cancelled", null])
      assert.equal(state(step, result), "uncertain", `${step} ${result}`);
  // Dibatalkan saat mengantre, atau runner hilang: GitHub tidak mencatat langkahnya.
  assert.equal(deploymentState(attemptOf("cancelled", []).job), "uncertain");
  const running = attemptOf(null, steps("production"), "in_progress");
  assert.equal(deploymentState(running.job), "uncertain");
  const renamed = [{ name: "Langkah baru", conclusion: "success" }];
  assert.equal(deploymentState(attemptOf("failure", renamed).job), "uncertain");
  assert.equal(deploymentState(null), "uncertain");
});

for (const [environment, run] of [
  ["development", (attempt) => ciRun(SKIPPED, attempt)],
  ["production", (attempt) => releaseRun(21, REQUEST, attempt)],
]) {
  test(`${environment}: klaim dilepas bila hasilnya pasti, dan izinnya ditutup lebih dulu`, async () => {
    for (const [failed, version, expected] of [
      ["", LIVE, "installed"],
      ["smoke:web", LIVE, "installed"],
      ["pnpm build", "1234567", "untouched"],
    ]) {
      const attempt = attemptOf(failed ? "failure" : "success", steps(environment, failed));
      const change = { runs: [run(attempt)], version };
      const { outcome, client, calls, problem } = await settle(environment, change);
      assert.equal(problem, undefined);
      assert.equal(outcome, expected);
      assert.equal(client.claimHolder(environment), "none");
      const gate = environment === "production" ? "DEPLOY_PRODUCTION" : "DEPLOY_STAGING";
      assert.equal(calls.at(-1), "lepas");
      assert.deepEqual([...new Set(calls.slice(0, -1))], [`${gate}=false`]);
    }
  });

  test(`${environment}: klaim tetap dipegang selama hasilnya belum pasti`, async () => {
    const ok = passed(environment);
    const failed = (step, result) => run(attemptOf("failure", steps(environment, step, result)));
    const good = { runs: [run(ok)], version: LIVE };
    const cases = {
      "masih berjalan": [{ runs: [run(attemptOf(null, [], "in_progress"))], version: LIVE }],
      "terputus di migration": [{ runs: [failed(MIGRATION, "cancelled")] }],
      "langkah pasang gagal": [{ runs: [failed(WORKER)] }],
      "versi tidak terbaca": [{ runs: [run(ok)], version: null }],
      "berhasil tetapi versi lama": [{ runs: [run(ok)] }],
      "tak tersentuh tetapi versi baru": [{ runs: [failed("pnpm build")], version: LIVE }],
      "run diulang": [{ ...good, runs: [{ ...run(ok), attempts: [...run(ok).attempts, ok] }] }],
      "klaim commit lain": [good, { sha: "b".repeat(40) }],
      "klaim permintaan lain": [good, { request: "99-2" }],
      "run belum terlihat": [{ runs: [ciRun(SKIPPED)] }],
      "tanpa klaim": [good, null],
    };
    for (const [name, [change, claim]] of Object.entries(cases)) {
      const { problem, calls, isHeld } = await settle(environment, change, claim);
      assert.ok(problem, name);
      assert.deepEqual(calls, [], name);
      assert.equal(isHeld, claim !== null, name);
    }
  });

  test(`${environment}: permintaan tanpa run dilepas hanya sesudah izinnya pasti mati`, async () => {
    const change = { runs: [ciRun(SKIPPED)] };
    const early = await settle(environment, change, { minutes: 29 });
    assert.match(early.problem, /belum terlihat/);
    const late = await settle(environment, change, { minutes: 31 });
    assert.deepEqual([late.problem, late.isHeld], [undefined, false]);
  });
}

test("klaim tidak dilepas bila izinnya tidak bisa ditutup", async () => {
  const { problem, calls, isHeld } = await settle("production", {
    runs: [releaseRun(21, REQUEST, passed("production"))],
    version: LIVE,
    gates: { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: `permit:${SHA}:${REQUEST}:1` },
    refuse: (label) => label === "DEPLOY_PRODUCTION=false",
  });
  assert.match(problem, /belum kembali false/);
  assert.equal(isHeld, true);
  assert.equal(calls.includes("lepas"), false);
});

test("run yang muncul saat izinnya sedang ditutup membuat klaim tetap dipegang", async () => {
  const github = fake({ runs: [ciRun(SKIPPED)] });
  hold(github.state, "production", REQUEST, { minutes: 31 });
  github.state.refuse = (label) => {
    if (label === "DEPLOY_PRODUCTION=false" && github.state.runs.length === 1)
      github.state.runs.unshift(releaseRun(21, REQUEST, attemptOf(null, [], "in_progress")));
    return false;
  };
  const options = { fetchHealth: github.fetchHealth("production"), wait: noWait };
  const { problem } = await settleClaim(github.client, "production", SHA, options);
  assert.match(problem, /masih berjalan/);
  assert.equal(github.calls.includes("lepas"), false);
});

test("klaim dan sakelar milik pemegang lain tidak disentuh", async () => {
  const { client, state, calls } = fake();
  hold(state, "production", REQUEST);
  assert.equal(await dropClaim(client, "production", "tag-lain", noWait), false);
  assert.deepEqual(calls, []);
});

test("versi terpasang hanya dipercaya bila lingkungannya benar dan bentuknya commit", async () => {
  const answer = (data) => async () => Response.json({ data });
  const read = (request) => installedVersion("production", request);
  assert.equal(await read(answer({ environment: "production", version: LIVE })), LIVE);
  for (const request of [
    answer({ environment: "development", version: LIVE }),
    answer({ environment: "production", version: "dev" }),
    answer(undefined),
    async () => new Response("<html>", { status: 403 }),
    async () => Promise.reject(new Error("putus")),
  ])
    assert.equal(await read(request), null);
});
