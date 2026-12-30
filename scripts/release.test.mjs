import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TARGETS } from "./deploy-config.mjs";
import {
  createClient,
  evidence,
  finish,
  liveProblem,
  main,
  pendingChanges,
  readiness,
  start,
  withGate,
} from "./release.mjs";

const SHA = "a".repeat(40);
const config = readFileSync(new URL("../apps/api/wrangler.jsonc", import.meta.url), "utf8");
const noWait = async () => {};
const domain = (name) => TARGETS[name].domain;

/** GitHub dan Git palsu. `calls` mencatat hanya perintah yang mengubah sesuatu. */
function fake(change = {}) {
  const state = {
    gates: { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: "false" },
    heads: { main: SHA, development: SHA },
    ci: { id: 10, status: "completed", conclusion: "success", run_attempt: 1 },
    release: { id: 20, status: "completed", conclusion: "success", run_attempt: 1 },
    deployJob: { id: 30, status: "completed", conclusion: "skipped", steps: [] },
    environment: "branch:main",
    refuse: () => false,
    onStart: () => {},
    ...change,
  };
  const calls = [];
  const write = (label, action) => {
    calls.push(label);
    if (state.refuse(label)) return null;
    action();
    return "";
  };
  const run = (command, args) => {
    const text = args.join(" ");
    if (command === "git") {
      if (args[0] === "show") return config;
      if (args[0] === "ls-tree") return "apps/api/wrangler.jsonc\napps/api/src";
      if (args[0] === "diff") return state.diff ?? "";
      return "";
    }
    if (text.startsWith("repo view")) return "pemilik/repo\n";
    if (text.startsWith("variable get")) return `${state.gates[args[2]]}\n`;
    if (text.startsWith("variable set"))
      return write(`${args[2]}=${args.at(-1)}`, () => {
        state.gates[args[2]] = args.at(-1);
      });
    if (text.startsWith("workflow run")) return write("dispatch", () => state.onStart(state));
    if (text.startsWith("run rerun"))
      return write(`rerun ${args.at(-1)}`, () => state.onStart(state));
    const path = args[1];
    if (path.includes("deployment-branch-policies")) return state.environment;
    if (text.startsWith("run view")) return state.log ?? "";
    if (path.includes("/branches/")) return state.heads[path.split("/").at(-1)];
    if (path.includes("/jobs")) return JSON.stringify(state.deployJob);
    if (/actions\/runs\/\d+$/.test(path))
      return JSON.stringify(path.endsWith(String(state.release.id)) ? state.release : state.ci);
    if (path.includes("deploy-production.yml")) return JSON.stringify(state.release);
    if (path.includes("ci.yml"))
      return args.at(-1).includes("{id") ? JSON.stringify(state.ci) : state.ci.conclusion;
    throw new Error(`Tidak dikenal: ${text}`);
  };
  return { client: createClient(run), state, calls };
}
const problemsOf = (change, environment, sha = SHA, confirmation = domain(environment)) =>
  readiness(fake(change).client, environment, sha, confirmation).problems;

for (const environment of ["development", "production"]) {
  test(`${environment}: memeriksa tidak mengubah apa pun, dan lulus bila lengkap`, () => {
    const { client, calls } = fake();
    assert.deepEqual(readiness(client, environment, SHA, domain(environment)).problems, []);
    assert.deepEqual(calls, []);
  });

  test(`${environment}: ditolak bila sakelar mana pun menyala`, () => {
    for (const gate of ["DEPLOY_STAGING", "DEPLOY_PRODUCTION"]) {
      const gates = { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: "false", [gate]: "true" };
      assert.match(problemsOf({ gates }, environment).join(), new RegExp(`${gate} harus false`));
    }
  });

  test(`${environment}: ditolak bila bukan ujung branch, SHA pendek, atau alamatnya salah`, () => {
    const heads = { main: "b".repeat(40), development: "b".repeat(40) };
    assert.match(problemsOf({ heads }, environment).join(), /bukan commit ini/);
    assert.match(problemsOf({}, environment, "aaaaaaa").join(), /40 karakter/);
    const other = environment === "production" ? "development" : "production";
    assert.match(problemsOf({}, environment, SHA, domain(other)).join(), /Konfirmasi/);
    assert.match(problemsOf({}, environment, SHA, "").join(), /Konfirmasi/);
  });
}

test("production: ditolak bila ada rilis berjalan, CI gagal, atau Environment terbuka", () => {
  const release = { id: 20, status: "in_progress", conclusion: null, run_attempt: 1 };
  assert.match(problemsOf({ release }, "production").join(), /rilis lain/);
  const ci = { id: 10, status: "completed", conclusion: "failure", run_attempt: 1 };
  assert.match(problemsOf({ ci }, "production").join(), /CI commit itu di main/);
  assert.match(problemsOf({ environment: "" }, "production").join(), /Environment production/);
});

test("development: ditolak bila CI belum lulus atau commit itu sudah dipasang", () => {
  const ci = { id: 10, status: "in_progress", conclusion: null, run_attempt: 1 };
  assert.match(problemsOf({ ci }, "development").join(), /belum lulus/);
  for (const conclusion of ["success", "failure", null]) {
    const deployJob = { id: 30, status: "completed", conclusion, steps: [] };
    assert.match(problemsOf({ deployJob }, "development").join(), /Jangan diulang/);
  }
});

test("production: satu dispatch, dan sakelar mati sesudah syarat terakhir lulus", async () => {
  const { client, state, calls } = fake({
    onStart: (current) => {
      assert.equal(current.gates.DEPLOY_PRODUCTION, "true");
      current.release = { id: 21, status: "in_progress", conclusion: null, run_attempt: 1 };
      current.deployJob.steps = [
        { name: "Run node scripts/check-release.mjs", conclusion: "success" },
      ];
    },
  });
  const id = await withGate(
    client,
    "DEPLOY_PRODUCTION",
    () => start(client, "production", SHA, undefined, noWait),
    noWait,
  );
  assert.equal(id, 21);
  assert.deepEqual(calls, ["DEPLOY_PRODUCTION=true", "dispatch", "DEPLOY_PRODUCTION=false"]);
  assert.equal(state.gates.DEPLOY_PRODUCTION, "false");
});

test("development: hanya job yang terlewat, dan hasil percobaan lama tidak dianggap baru", async () => {
  const { client, state, calls } = fake({
    onStart: (current) => {
      current.deployJob.steps = [
        { name: "Run node scripts/check-target.mjs development", conclusion: "success" },
      ];
    },
  });
  const { source } = readiness(client, "development", SHA, domain("development"));
  let polls = 0;
  const wait = async () => {
    polls += 1;
    if (polls === 3) state.ci = { ...state.ci, status: "in_progress", run_attempt: 2 };
  };
  await withGate(
    client,
    "DEPLOY_STAGING",
    () => start(client, "development", SHA, source, wait),
    noWait,
  );
  assert.equal(polls, 3);
  assert.deepEqual(calls, ["DEPLOY_STAGING=true", "rerun 30", "DEPLOY_STAGING=false"]);
});

test("sakelar tetap dimatikan bila pemasangan ditolak atau tidak pernah berjalan", async () => {
  const refused = fake({ refuse: (label) => label === "dispatch" });
  const silent = fake();
  for (const { client, state } of [refused, silent]) {
    await assert.rejects(
      withGate(
        client,
        "DEPLOY_PRODUCTION",
        () => start(client, "production", SHA, undefined, noWait),
        noWait,
      ),
      /Belum ada yang berubah|belum berjalan/,
    );
    assert.equal(state.gates.DEPLOY_PRODUCTION, "false");
  }
});

test("Ctrl+C mematikan sakelar sebelum keluar", async (t) => {
  const { client, state } = fake();
  const exit = t.mock.method(process, "exit", () => {});
  const before = process.listenerCount("SIGINT");
  await withGate(
    client,
    "DEPLOY_STAGING",
    async () => {
      assert.equal(state.gates.DEPLOY_STAGING, "true");
      process.emit("SIGINT");
      assert.equal(state.gates.DEPLOY_STAGING, "false");
    },
    noWait,
  );
  assert.deepEqual(exit.mock.calls[0].arguments, [130]);
  assert.equal(process.listenerCount("SIGINT"), before);
});

test("sakelar yang tidak bisa dimatikan dilaporkan sebagai bahaya, bukan keberhasilan", async () => {
  const { client, calls } = fake({ refuse: (label) => label === "DEPLOY_PRODUCTION=false" });
  await assert.rejects(
    withGate(client, "DEPLOY_PRODUCTION", async () => 1, noWait),
    /BAHAYA: DEPLOY_PRODUCTION/,
  );
  assert.equal(calls.filter((call) => call.endsWith("false")).length, 5);
});

test("commit yang sudah melayani tidak dipasang ulang", () => {
  assert.match(liveProblem("aaaaaaa", SHA) ?? "", /sudah terpasang/);
  assert.equal(liveProblem("bbbbbbb", SHA), null);
  assert.equal(liveProblem(null, SHA), null);
});

test("migration baru dibaca dari versi yang sedang melayani; yang tak terbaca tidak dianggap kosong", async () => {
  const { client } = fake({ diff: "database/migrations/0016_contoh.sql" });
  const answer = (version) => async () => Response.json({ data: { version } });
  assert.deepEqual(await pendingChanges(client, "production", SHA, answer("1234567")), {
    version: "1234567",
    migrations: ["database/migrations/0016_contoh.sql"],
  });
  for (const request of [answer("dev"), async () => Promise.reject(new Error("putus"))])
    assert.deepEqual(await pendingChanges(client, "production", SHA, request), {
      version: null,
      migrations: null,
    });
});

test("menunggu selesai, dan bukti log tidak memuat baris lain", async () => {
  const { client, state } = fake();
  state.release = { ...state.release, status: "in_progress" };
  const wait = async () => {
    state.release = { ...state.release, status: "completed", conclusion: "failure" };
  };
  assert.equal(await finish(client, 20, wait), "failure");
  const log = [
    "2026-01-01T00:00:00Z ⚠️ The current bookmark is '000000ab-0001'",
    "2026-01-01T00:00:01Z   `wrangler d1 time-travel restore DB --bookmark=000000ab-0001`",
    "2026-01-01T00:00:02Z │ 0016_contoh.sql │ ✅ │",
    "2026-01-01T00:00:03Z CLOUDFLARE_API_TOKEN: ***",
    "2026-01-01T00:00:04Z Current Version ID: 5db81f8d-497b",
    "2026-01-01T00:00:05Z Deployment siap: production 8830853",
    "2026-01-01T00:00:06Z OK    containment production",
  ].join("\n");
  assert.deepEqual(evidence(log), [
    "Titik pemulihan D1: 000000ab-0001",
    "Migration: 0016_contoh.sql",
    "Versi Worker: 5db81f8d-497b",
    "Kesiapan: Deployment siap: production 8830853",
    "Smoke test: OK    containment production",
  ]);
});

/** Menjalankan perintah utuh terhadap GitHub palsu. Tidak ada jaringan dan tidak ada jeda. */
async function command(t, args, change, version = "1234567") {
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(line));
  const { client, state, calls } = fake(change);
  const request = async () => Response.json({ data: { version } });
  const code = await main(args, { client, request, wait: noWait }).finally(() =>
    t.mock.restoreAll(),
  );
  return { code, output: lines.join("\n"), state, calls };
}
const releasing = (conclusion) => (current) => {
  current.release = { id: 21, status: "completed", conclusion, run_attempt: 1 };
  current.deployJob.steps = [{ name: "Run node scripts/check-release.mjs", conclusion: "success" }];
};

for (const environment of ["development", "production"]) {
  test(`${environment}: perintah check tidak pernah mengubah apa pun`, async (t) => {
    const ready = await command(t, ["check", environment, SHA]);
    assert.deepEqual([ready.code, ready.calls], [0, []]);
    const live = await command(t, ["check", environment, SHA], {}, "aaaaaaa");
    assert.deepEqual([live.code, live.calls], [1, []]);
    assert.match(live.output, /KURANG Commit ini sudah terpasang/);
  });

  test(`${environment}: perintah run berhenti sebelum sakelar bila ada yang kurang`, async (t) => {
    const heads = { main: "b".repeat(40), development: "b".repeat(40) };
    const cases = [
      [["run", environment, SHA], {}],
      [["run", environment, SHA, "alamat-lain"], {}],
      [["run", environment, SHA, domain(environment)], { heads }],
      [["run", environment, SHA, domain(environment)], {}, "aaaaaaa"],
    ];
    for (const [args, change, version] of cases) {
      const { code, calls } = await command(t, args, change, version);
      assert.deepEqual([code, calls], [1, []]);
    }
  });
}

test("perintah yang tidak dikenal hanya menampilkan cara pakai", async (t) => {
  for (const args of [[], ["deploy", "production", SHA], ["run", "staging", SHA]]) {
    const { code, output, calls } = await command(t, args);
    assert.deepEqual([code, calls], [1, []]);
    assert.match(output, /Pemakaian/);
  }
});

test("perintah run production: satu dispatch, sakelar mati, hasil dilaporkan apa adanya", async (t) => {
  const args = ["run", "production", SHA, domain("production")];
  for (const conclusion of ["success", "failure"]) {
    const { code, output, state, calls } = await command(t, args, {
      onStart: releasing(conclusion),
      log: "2026-01-01T00:00:04Z Current Version ID: 5db81f8d-497b",
    });
    assert.equal(code, conclusion === "success" ? 0 : 1);
    assert.deepEqual(calls, ["DEPLOY_PRODUCTION=true", "dispatch", "DEPLOY_PRODUCTION=false"]);
    assert.equal(state.gates.DEPLOY_PRODUCTION, "false");
    assert.match(output, new RegExp(`Hasil: ${conclusion}`));
    assert.match(output, /Versi Worker: 5db81f8d-497b/);
    assert.equal(/Jangan Re-run/.test(output), conclusion === "failure");
  }
});
