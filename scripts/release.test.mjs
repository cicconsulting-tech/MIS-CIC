import assert from "node:assert/strict";
import { test } from "node:test";
import { TARGETS } from "./deploy-config.mjs";
import { attemptRequest, permitProblem } from "./deploy-permit.mjs";
import {
  evidence,
  finish,
  installedProblem,
  main,
  pendingChanges,
  readiness,
  start,
  takeClaim,
  withPermit,
} from "./release.mjs";
import { attemptOf, ciRun, fake, hold, releaseRun, SHA, SKIPPED, steps } from "./release-fake.mjs";
import { createClient, dropClaim } from "./release-state.mjs";

const noWait = async () => {};
const domain = (name) => TARGETS[name].domain;
const CLAIM = "refs/tags/deploy-claim/production";
const LIVE = SHA.slice(0, 7);
/** Run milik permintaan itu muncul dan selesai dengan hasil tertentu. */
const releasing =
  (conclusion, id = 21) =>
  (state, request) => {
    const failed = conclusion === "success" ? "" : "smoke:web";
    state.runs.unshift(releaseRun(id, request, attemptOf(conclusion, steps("production", failed))));
    state.version = LIVE;
  };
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

test("ditolak bila klaim dipegang orang lain, atau workflow-nya belum memeriksa klaim", () => {
  for (const environment of ["development", "production"]) {
    const refs = { [`refs/tags/deploy-claim/${environment}`]: "tag9" };
    assert.match(problemsOf({ refs }, environment).join(), /memegang klaim/);
    const workflow = "vars.X == 'true' || startsWith(vars.X, format('permit:{0}:', sha))";
    assert.match(problemsOf({ workflow }, environment).join(), /belum memeriksa/);
  }
});

test("production: ditolak bila ada rilis berjalan, CI gagal, atau Environment terbuka", () => {
  const running = attemptOf(null, [], "in_progress");
  const done = attemptOf("success", steps("production"));
  // Run lama yang diulang tidak menjadi run terbaru, tetapi tetap sedang berjalan.
  for (const runs of [
    [releaseRun(20, "lama", running)],
    [releaseRun(20, "baru", done), releaseRun(19, "lama", done, running)],
  ])
    assert.match(problemsOf({ runs }, "production").join(), /Ada run lain/);
  assert.match(problemsOf({ mainCi: "failure" }, "production").join(), /CI commit itu di main/);
  assert.match(problemsOf({ environment: "" }, "production").join(), /Environment production/);
});

test("development: ditolak bila CI belum lulus atau commit itu sudah dipasang", () => {
  const running = [ciRun(attemptOf(null, [], "in_progress"))];
  assert.match(problemsOf({ runs: running }, "development").join(), /belum lulus/);
  for (const conclusion of ["success", "failure", null]) {
    const runs = [ciRun(attemptOf(conclusion, steps("development")))];
    assert.match(problemsOf({ runs }, "development").join(), /Jangan diulang/);
  }
});

test("development: hanya job yang terlewat, dan hasil percobaan lama tidak dianggap baru", async () => {
  const { client, state, calls } = fake({ runs: [ciRun(SKIPPED)] });
  const { source } = readiness(client, "development", SHA, domain("development"));
  const request = attemptRequest(10, 2);
  const running = attemptOf(null, steps("development", "pnpm build", null), "in_progress");
  let polls = 0;
  const wait = async () => {
    polls += 1;
    if (polls === 3) state.runs[0].attempts.push(running);
    if (polls === 5) running.job.steps = steps("development", " d1 migrations ", null);
  };
  const ticket = await start(client, "development", SHA, { request, source }, wait);
  assert.deepEqual([ticket.id, ticket.attempt, ticket.sha, ticket.request], [10, 2, SHA, request]);
  assert.equal(polls, 5);
  assert.deepEqual(calls, ["rerun 1001"]);
});

test("rerun saat dipantau: hasil percobaan lain tidak pernah dilaporkan", async () => {
  const running = attemptOf(null, [], "in_progress");
  const { client, state } = fake({ runs: [ciRun(SKIPPED, running)] });
  const request = attemptRequest(10, 2);
  const ticket = { environment: "development", sha: SHA, request, id: 10, attempt: 2 };
  const rerun = async () => {
    const success = attemptOf("success", steps("development"));
    state.runs[0].attempts = [SKIPPED, attemptOf("cancelled", []), success];
  };
  await assert.rejects(finish(client, ticket, rerun), /sudah diulang/);
  // Rerun orang lain sudah menghabiskan nomor percobaan sebelum permintaan ini tercatat.
  const source = { runId: 10, attempt: 1, job: { id: 1001 } };
  await assert.rejects(
    start(client, "development", SHA, { request, source }, noWait),
    /sudah diulang/,
  );
});

test("proses mati paksa: izin yang tertinggal tidak bisa memasang commit, run, atau waktu lain", async () => {
  const { client, state } = fake();
  const permit = { value: "" };
  // Tidak ada penanganan sinyal yang berjalan: `work` tidak pernah selesai, seperti proses yang dimatikan.
  void withPermit(
    client,
    "DEPLOY_STAGING",
    `permit:${SHA}:${attemptRequest(10, 2)}:${Math.floor(Date.now() / 1000) + 600}`,
    () => {
      permit.value = state.gates.DEPLOY_STAGING;
      return new Promise(() => {});
    },
  );
  assert.equal(state.gates.DEPLOY_STAGING, permit.value);
  assert.notEqual(permit.value, "true");
  // Push berikutnya ke development: syarat `if` di ci.yml mencari SHA miliknya sendiri.
  const next = "b".repeat(40);
  assert.equal(permit.value.startsWith(`permit:${next}:`), false);
  const later = Math.floor(Date.now() / 1000) + 601;
  assert.equal(permitProblem(permit.value, SHA, attemptRequest(10, 2)), null);
  assert.match(permitProblem(permit.value, next, attemptRequest(11, 1)) ?? "", /commit lain/);
  assert.match(permitProblem(permit.value, SHA, attemptRequest(10, 3)) ?? "", /run lain/);
  assert.match(permitProblem(permit.value, SHA, attemptRequest(10, 2), later) ?? "", /kedaluwarsa/);
  // Dan percobaan otomatis berikutnya ditolak selama sakelarnya belum dibersihkan.
  assert.match(problemsOf(state, "development").join(), /DEPLOY_STAGING harus false/);
  for (const signal of ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"])
    process.removeAllListeners(signal);
});

test("Ctrl+C mematikan sakelar sebelum keluar", async (t) => {
  const { client, state } = fake();
  const exit = t.mock.method(process, "exit", () => {});
  t.mock.method(console, "log", () => {});
  const before = process.listenerCount("SIGINT");
  await withPermit(
    client,
    "DEPLOY_STAGING",
    "permit:contoh",
    async () => {
      assert.equal(state.gates.DEPLOY_STAGING, "permit:contoh");
      process.emit("SIGINT");
      assert.equal(state.gates.DEPLOY_STAGING, "false");
    },
    noWait,
  );
  assert.deepEqual(exit.mock.calls[0].arguments, [130]);
  assert.equal(process.listenerCount("SIGINT"), before);
});

test("klaim: dari dua komputer hanya satu yang berhasil, dan hanya pemiliknya yang bisa melepas", () => {
  const { client, run, state } = fake();
  const other = createClient(run);
  const mine = takeClaim(client, "production", SHA, "aaa");
  assert.ok(mine);
  assert.equal(takeClaim(other, "production", SHA, "bbb"), null);
  dropClaim(other, "production", "tag2");
  assert.equal(state.refs[CLAIM], mine);
  assert.ok(takeClaim(other, "development", SHA, "ccc"));
  assert.equal(dropClaim(client, "production", mine), null);
  assert.ok(takeClaim(other, "production", SHA, "ddd"));
});

test("klaim: dua klaim untuk permintaan yang sama pada saat yang sama tetap berbeda", (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() });
  const { client, state } = fake();
  takeClaim(client, "development", SHA, "10-2");
  takeClaim(client, "development", SHA, "10-2");
  const notes = Object.values(state.objects).map(({ message }) => message);
  assert.equal(new Set(notes).size, 2);
  assert.equal(client.readClaim("development").request, "10-2");
});

test("klaim: jawaban yang hilang di jalan tetap dikenali sebagai milik sendiri", () => {
  const { client, run, state } = fake();
  const lossy = createClient((command, args) => {
    const answer = run(command, args);
    return args.join(" ").includes("git/refs") ? null : answer;
  });
  assert.equal(takeClaim(lossy, "production", SHA, "satu"), state.refs[CLAIM]);
  assert.equal(takeClaim(client, "production", SHA, "dua"), null);
});

test("run orang lain yang lebih baru tidak pernah dianggap milik permintaan ini", async () => {
  const { client, state } = fake();
  const done = attemptOf("success", steps("production"));
  let polls = 0;
  const wait = async () => {
    polls += 1;
    if (polls === 1) state.runs.unshift(releaseRun(98, "lain", done));
    if (polls === 3) {
      releasing("failure", 97)(state, "milikku");
      state.runs.unshift(releaseRun(99, "lain", done));
    }
  };
  const ticket = await start(client, "production", SHA, { request: "milikku" }, wait);
  assert.deepEqual([ticket.id, ticket.attempt, polls], [97, 1, 3]);
  await assert.rejects(
    start(client, "production", SHA, { request: "tidak-pernah-muncul" }, noWait),
    /belum berjalan/,
  );
  releasing("success", 100)(state, "milikku");
  await assert.rejects(
    start(client, "production", SHA, { request: "milikku" }, noWait),
    /2 run untuk satu permintaan/,
  );
});

test("dispatch yang jawabannya hilang tetap dicari run-nya, dan yang ditolak berhenti", async () => {
  const lost = fake({ refuse: (label) => label === "dispatch" });
  releasing("success")(lost.state, "satu");
  const ticket = await start(lost.client, "production", SHA, { request: "satu" }, noWait);
  assert.equal(ticket.id, 21);
  await assert.rejects(
    start(lost.client, "production", SHA, { request: "dua" }, noWait),
    /menolak memulai/,
  );
});

test("hasil diambil dari job pemasangannya: run yang lulus karena job terlewat bukan keberhasilan", async () => {
  const ticket = { environment: "development", sha: SHA, request: "10-1", id: 10, attempt: 1 };
  const result = (attempt) => finish(fake({ runs: [ciRun(attempt)] }).client, ticket, noWait);
  const success = attemptOf("success", steps("development"));
  assert.equal(await result(SKIPPED), "skipped");
  assert.equal(await result(success), "success");
  assert.equal(await result({ ...success, conclusion: "failure" }), "failure");
  assert.equal(await result({ ...success, job: null }), "tidak terbaca");
});

test("tanpa versi terpasang yang pasti, pemasangan dihentikan", () => {
  const problem = (version, migrations = []) => installedProblem({ version, migrations }, SHA);
  assert.equal(problem("bbbbbbb"), null);
  assert.match(problem(LIVE), /sudah terpasang/);
  assert.match(problem(null), /tidak bisa dipastikan/);
  assert.match(problem("bbbbbbb", null), /bukan commit yang dikenal/);
});

test("migration baru dibaca dari versi yang sedang melayani; yang tak terbaca tidak dianggap kosong", async () => {
  const read = (change) => {
    const { client, fetchHealth } = fake(change);
    return pendingChanges(client, "production", SHA, fetchHealth("production"));
  };
  const diff = "database/migrations/0016_contoh.sql";
  assert.deepEqual(await read({ diff }), { version: "1234567", migrations: [diff] });
  assert.deepEqual(await read({ diff: null }), { version: "1234567", migrations: null });
  assert.deepEqual(await read({ version: null }), { version: null, migrations: null });
});

test("menunggu selesai, dan bukti log tidak memuat baris lain", async () => {
  const running = attemptOf(null, [], "in_progress");
  const { client, state } = fake({ runs: [releaseRun(20, "satu", running)] });
  const wait = async () => {
    state.runs[0].attempts[0] = attemptOf("failure", steps("production", "smoke:web"));
  };
  const ticket = { environment: "production", sha: SHA, request: "satu", id: 20, attempt: 1 };
  assert.equal(await finish(client, ticket, wait), "failure");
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
async function command(t, args, change, shared = fake(change)) {
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(line));
  const { client, state, calls } = shared;
  const fetchHealth = shared.fetchHealth(args[1]);
  const code = await main(args, { client, fetchHealth, wait: noWait }).finally(() =>
    t.mock.restoreAll(),
  );
  return { code, output: lines.join("\n"), state, calls };
}
for (const environment of ["development", "production"]) {
  test(`${environment}: perintah check tidak pernah mengubah apa pun`, async (t) => {
    const ready = await command(t, ["check", environment, SHA]);
    assert.deepEqual([ready.code, ready.calls], [0, []]);
    const live = await command(t, ["check", environment, SHA], { version: LIVE });
    assert.deepEqual([live.code, live.calls], [1, []]);
    assert.match(live.output, /KURANG Commit ini sudah terpasang/);
  });

  test(`${environment}: perintah run berhenti sebelum klaim bila ada yang kurang`, async (t) => {
    const heads = { main: "b".repeat(40), development: "b".repeat(40) };
    const full = ["run", environment, SHA, domain(environment)];
    const cases = [
      [["run", environment, SHA], {}],
      [["run", environment, SHA, "alamat-lain"], {}],
      [full, { heads }],
      [full, { version: LIVE }],
      [full, { version: null }],
      [full, { diff: null }],
    ];
    for (const [args, change] of cases) {
      const { code, calls } = await command(t, args, change);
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

const RUN = ["run", "production", SHA, domain("production")];
const STEPS = ["klaim", "DEPLOY_PRODUCTION=izin", "dispatch", "DEPLOY_PRODUCTION=false"];

test("perintah run production: klaim, izin, satu dispatch, sakelar mati, hasil apa adanya", async (t) => {
  for (const conclusion of ["success", "failure"]) {
    let request = "";
    const { code, output, state, calls } = await command(t, RUN, {
      onStart: (current, sent) => {
        request = sent;
        assert.equal(permitProblem(current.gates.DEPLOY_PRODUCTION, SHA, sent), null);
        const claim = current.objects[current.refs[CLAIM]];
        assert.equal(claim.parent, SHA);
        assert.ok(claim.message.startsWith(`${sent} `));
        releasing(conclusion)(current, sent);
      },
      log: { 1: "2026-01-01T00:00:04Z Current Version ID: 5db81f8d-497b" },
    });
    assert.match(request, /^[0-9a-f]{32}$/);
    assert.equal(code, conclusion === "success" ? 0 : 1);
    assert.deepEqual(calls.slice(0, 4), STEPS);
    // Yang gagal tetap memegang klaim, supaya tidak diulang sebelum penyebabnya diketahui.
    assert.equal(calls.includes("lepas"), conclusion === "success");
    assert.equal(CLAIM in state.refs, conclusion === "failure");
    assert.equal(state.gates.DEPLOY_PRODUCTION, "false");
    assert.match(output, new RegExp(`Hasil: ${conclusion}`));
    assert.match(output, /Versi Worker: 5db81f8d-497b/);
    assert.equal(/pnpm release recover production/.test(output), conclusion === "failure");
  }
});

test("run yang berhasil tetapi versinya tidak cocok tetap memegang klaim", async (t) => {
  for (const version of ["1234567", null]) {
    const { code, output, state } = await command(t, RUN, {
      onStart: (current, sent) => {
        releasing("success")(current, sent);
        current.version = version;
      },
    });
    assert.equal(code, 1);
    assert.match(output, /klaimnya belum dilepas/);
    assert.ok(state.refs[CLAIM]);
  }
});

test("perintah run development: izinnya untuk percobaan run berikutnya, lalu klaim dilepas", async (t) => {
  const args = ["run", "development", SHA, domain("development")];
  const { code, state, calls, output } = await command(t, args, {
    onStart: (current) => {
      const gate = current.gates.DEPLOY_STAGING;
      assert.equal(permitProblem(gate, SHA, attemptRequest(10, 2)), null);
      current.runs[0].attempts = [SKIPPED, attemptOf("success", steps("development"))];
      current.version = LIVE;
    },
    log: { 2: "2026-01-01T00:00:04Z Current Version ID: 5db81f8d-497b" },
  });
  assert.equal(code, 0);
  assert.deepEqual(calls.slice(0, 4), [
    "klaim",
    "DEPLOY_STAGING=izin",
    "rerun 1001",
    "DEPLOY_STAGING=false",
  ]);
  assert.equal(calls.at(-1), "lepas");
  assert.match(output, /runs\/10\/attempts\/2/);
  assert.match(output, /5db81f8d-497b/);
  assert.deepEqual(state.refs, {});
});

test("dua perintah run bersamaan hanya menghasilkan satu dispatch", async (t) => {
  const first = fake();
  const second = { ...first, client: createClient(first.run) };
  // Pemanggil kedua sudah lolos pemeriksaan awal, lalu kalah saat mengambil klaim.
  const original = second.client.createClaim;
  second.client.createClaim = (...args) => {
    takeClaim(first.client, "production", SHA, "pertama");
    return original(...args);
  };
  const rival = await command(t, RUN, {}, second);
  assert.equal(rival.code, 1);
  assert.match(rival.output, /baru saja mengambil klaim/);
  assert.equal(first.calls.includes("dispatch"), false);
  assert.equal(first.state.gates.DEPLOY_PRODUCTION, "false");
  assert.ok(first.state.refs[CLAIM]);
});

test("sesudah klaim: versi yang berubah atau tak terbaca membatalkan permintaan ini", async (t) => {
  for (const [second, message] of [
    [LIVE, /sudah terpasang/],
    [null, /tidak bisa dipastikan/],
  ]) {
    const versions = ["1234567", second];
    const change = { version: () => versions.shift() };
    const { code, calls, output, state } = await command(t, RUN, change);
    assert.equal(code, 1);
    assert.deepEqual(calls, ["klaim", "lepas"]);
    assert.match(output, message);
    assert.deepEqual(state.refs, {});
  }
});

test("sakelar yang tidak bisa diisi melepas klaim; yang tidak bisa dimatikan menahannya", async (t) => {
  const blocked = fake({ refuse: (label) => label === "DEPLOY_PRODUCTION=izin" });
  await assert.rejects(command(t, RUN, {}, blocked), /tidak bisa diisi/);
  assert.equal(blocked.calls.includes("dispatch"), false);
  assert.deepEqual(blocked.state.refs, {});

  const stuck = await command(t, RUN, {
    onStart: releasing("success"),
    refuse: (label) => label === "DEPLOY_PRODUCTION=false",
  });
  assert.equal(stuck.code, 1);
  assert.match(stuck.output, /PERHATIAN: DEPLOY_PRODUCTION belum kembali false/);
  assert.equal(stuck.calls.includes("lepas"), false);
  assert.ok(stuck.state.refs[CLAIM]);
  assert.notEqual(stuck.state.gates.DEPLOY_PRODUCTION, "true");
});

test("perintah recover: tidak pernah memasang, dan butuh SHA serta alamat yang tepat", async (t) => {
  const request = "0".repeat(32);
  const held = (args) => {
    const github = fake();
    hold(github.state, "production", request);
    releasing("failure")(github.state, request);
    return command(t, ["recover", "production", ...args], {}, github);
  };
  const done = await held([SHA, domain("production")]);
  assert.equal(done.code, 0);
  assert.match(done.output, /validasi yang gagal/);
  assert.deepEqual(done.calls, ["lepas"]);
  for (const args of [
    [SHA],
    [SHA, domain("development")],
    [LIVE, domain("production")],
    ["b".repeat(40), domain("production")],
  ]) {
    const { code, calls } = await held(args);
    assert.deepEqual([code, calls], [1, []]);
  }
});
