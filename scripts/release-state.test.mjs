import assert from "node:assert/strict";
import { test } from "node:test";
import { installedVersion } from "./deploy-permit.mjs";
import { takeClaim } from "./release.mjs";
import { attemptOf, ciRun, fake, hold, releaseRun, SHA, SKIPPED, steps } from "./release-fake.mjs";
import {
  createClient,
  deploymentState,
  dropClaim,
  observe,
  PLANS,
  settleClaim,
} from "./release-state.mjs";

const REQUEST = "0123456789abcdef0123456789abcdef";
const LIVE = SHA.slice(0, 7);
const MIGRATION = " d1 migrations ";
const WORKER = "jsonc deploy --env ";
const CLAIM = "refs/tags/deploy-claim/production";
const passed = (environment) => attemptOf("success", steps(environment));
const dev = { environment: "development", sha: SHA, request: "10-2", id: 10, attempt: 2 };
const prod = { environment: "production", sha: SHA, request: REQUEST, id: 21, attempt: 1 };

/** Klaim yang tertinggal, lalu usaha melepasnya. */
async function settle(environment, change, claim = {}) {
  const github = fake(change);
  const request = environment === "production" ? REQUEST : "10-2";
  if (claim) hold(github.state, environment, claim.request ?? request, claim);
  const options = { fetchHealth: github.fetchHealth(environment) };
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
  test(`${environment}: klaim dilepas bila hasilnya pasti, tanpa menulis sakelar`, async () => {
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
      assert.deepEqual(calls, ["lepas"]);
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

test("klaim tidak dilepas selama sakelarnya belum false, dan sakelarnya tidak ditimpa", async () => {
  const { problem, calls, isHeld } = await settle("production", {
    runs: [releaseRun(21, REQUEST, passed("production"))],
    version: LIVE,
    gates: { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: `permit:${SHA}:${REQUEST}:1` },
  });
  assert.match(problem, /DEPLOY_PRODUCTION belum false/);
  assert.equal(isHeld, true);
  assert.deepEqual(calls, []);
});

test("klaim dan sakelar milik pemegang lain tidak disentuh", () => {
  const { client, state, calls } = fake();
  hold(state, "production", REQUEST);
  dropClaim(client, "production", "tag-lain");
  assert.deepEqual(state.refs, { [CLAIM]: "klaim" });
  assert.deepEqual(calls, ["lepas"]);
});

test("dua recover dan satu rilis baru: yang tertunda tidak menghapus klaim atau izin barunya", async () => {
  const attempt = passed("production");
  const github = fake({ runs: [releaseRun(21, REQUEST, attempt)], version: LIVE });
  hold(github.state, "production", REQUEST);
  const { state } = github;
  const permit = `permit:${SHA}:${"f".repeat(32)}:1`;
  let fresh = "";
  let first;
  state.refuse = (label) => {
    if (label !== "lepas" || fresh) return false;
    // Proses ini sudah lolos semua pemeriksaan dan tertunda tepat sebelum menghapus. Sementara itu
    // proses lain melepas klaim yang sama, lalu rilis berikutnya mengambilnya dan mengisi izinnya.
    fresh = "sedang";
    first = dropClaim(createClient(github.run), "production", "klaim");
    fresh = takeClaim(createClient(github.run), "production", SHA, "f".repeat(32));
    state.gates.DEPLOY_PRODUCTION = permit;
    return false;
  };
  const options = { fetchHealth: github.fetchHealth("production") };
  await settleClaim(github.client, "production", SHA, options);
  assert.equal(first, null);
  assert.ok(fresh);
  assert.deepEqual(state.refs, { [CLAIM]: fresh });
  assert.equal(state.gates.DEPLOY_PRODUCTION, permit);
  assert.equal(
    github.calls.some((call) => call.startsWith("DEPLOY_")),
    false,
  );
});

test("klaim berupa commit: GitHub menolak melepas tag beranotasi, dan klaim itu tetap dipegang", () => {
  const { client, run, state } = fake();
  const mine = takeClaim(client, "production", SHA, REQUEST);
  assert.equal(state.objects[mine].type, "commit");
  assert.equal(client.readClaim("production").sha, SHA);
  assert.equal(dropClaim(client, "production", mine), null);
  assert.deepEqual(state.refs, {});

  // Bentuk klaim yang lama. Uji di GitHub sungguhan menunjukkan pelepasannya selalu ditolak.
  const fields = [`object=${SHA}`, "type=commit", `message=${REQUEST} ${new Date().toISOString()}`];
  const args = ["api", "-X", "POST", "repos/pemilik/repo/git/tags", "--jq", ".sha"];
  const old = run("gh", [...args, ...fields.flatMap((field) => ["-f", field])]).trim();
  state.refs[CLAIM] = old;
  assert.equal(client.releaseClaim("production", old), null);
  assert.match(dropClaim(client, "production", old), /belum terlepas/);
  assert.equal(client.readClaim("production"), null);
  assert.equal(state.refs[CLAIM], old);
});

test("proses lama tidak bisa melepas klaim baru, walau commit dan permintaannya sama", () => {
  const { client, run, state } = fake();
  const other = createClient(run);
  const old = takeClaim(client, "development", SHA, "10-2");
  assert.equal(dropClaim(client, "development", old), null);
  const fresh = takeClaim(other, "development", SHA, "10-2");
  assert.ok(fresh && fresh !== old);
  assert.equal(client.releaseClaim("development", old), null);
  dropClaim(client, "development", old);
  assert.deepEqual(Object.values(state.refs), [fresh]);
});

test("pelepasan yang ditolak atau tidak terbaca hasilnya tetap dianggap memegang klaim", () => {
  const refused = fake({ refuse: (label) => label === "lepas" });
  hold(refused.state, "production", REQUEST);
  assert.match(dropClaim(refused.client, "production", "klaim"), /belum terlepas/);
  assert.ok(refused.state.refs[CLAIM]);
  const lost = fake();
  hold(lost.state, "production", REQUEST);
  const blind = createClient((command, args) =>
    args.join(" ").includes("matching-refs") ? null : lost.run(command, args),
  );
  assert.match(dropClaim(blind, "production", "klaim"), /belum terlepas/);
});

test("run production di luar 100 run pertama tetap ditemukan, jadi klaimnya tidak dilepas", async () => {
  const newer = Array.from({ length: 250 }, (_, index) =>
    releaseRun(500 - index, "lain", passed("production")),
  );
  // Migration sempat berjalan, tetapi Worker lama masih melayani: health saja tidak membuktikan apa pun.
  const broken = attemptOf("failure", steps("production", WORKER));
  const runs = [...newer, releaseRun(21, REQUEST, broken)];
  const { problem, isHeld, client, calls } = await settle("production", { runs }, { minutes: 90 });
  assert.deepEqual(client.requestRuns(REQUEST), [21]);
  assert.match(problem, /Run 21 percobaan 1 berhenti di tengah/);
  assert.equal(isHeld, true);
  assert.deepEqual(calls, []);
});

test("daftar run yang gagal dibaca atau tidak lengkap menahan klaim, walau sudah lama", async () => {
  const newer = Array.from({ length: 250 }, (_, index) =>
    releaseRun(500 - index, "lain", passed("production")),
  );
  const runs = [...newer, releaseRun(21, REQUEST, passed("production"))];
  for (const change of [{ unreadable: "runs" }, { visibleRuns: 100 }, { visibleRuns: 250 }]) {
    const result = await settle("production", { runs, ...change }, { minutes: 90 });
    assert.match(result.problem, /tidak terbaca lengkap/);
    assert.equal(result.isHeld, true);
    assert.deepEqual(result.calls, []);
  }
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
