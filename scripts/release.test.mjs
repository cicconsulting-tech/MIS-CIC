import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { TARGETS } from "./deploy-config.mjs";
import { attemptRequest, permitProblem } from "./deploy-permit.mjs";
import {
  createClient,
  dropClaim,
  evidence,
  finish,
  liveProblem,
  main,
  pendingChanges,
  readiness,
  start,
  takeClaim,
  withPermit,
} from "./release.mjs";

const SHA = "a".repeat(40);
const config = readFileSync(new URL("../apps/api/wrangler.jsonc", import.meta.url), "utf8");
const noWait = async () => {};
const domain = (name) => TARGETS[name].domain;
const TITLE = (request) => `Rilis production ${SHA} [${request}]`;

/**
 * GitHub dan Git palsu. `calls` mencatat hanya perintah yang mengubah sesuatu. Beberapa klien bisa
 * memakai satu `state`, seperti dua komputer di satu repository.
 */
function fake(change = {}) {
  const state = {
    gates: { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: "false" },
    heads: { main: SHA, development: SHA },
    ci: { id: 10, status: "completed", conclusion: "success", run_attempt: 1 },
    /** Run rilis production, terbaru dulu. */
    releases: [
      { id: 20, title: "Rilis lama", status: "completed", conclusion: "success", run_attempt: 1 },
    ],
    deployJob: { id: 30, status: "completed", conclusion: "skipped", steps: [] },
    environment: "branch:main",
    workflow: "startsWith(vars.X, format('permit:{0}:', sha))",
    refs: {},
    tags: 0,
    refuse: () => false,
    onStart: () => {},
    ...change,
  };
  const calls = [];
  const write = (label, action) => {
    calls.push(label);
    if (state.refuse(label)) return null;
    return action() ?? "";
  };
  const field = (args, name) =>
    args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
  const run = (command, args) => {
    const text = args.join(" ");
    if (command === "git") {
      if (args[0] === "show") return args[1].includes(".github/") ? state.workflow : config;
      if (args[0] === "ls-tree") return "apps/api/wrangler.jsonc\napps/api/src";
      if (args[0] === "diff") return state.diff ?? "";
      return "";
    }
    if (text.startsWith("repo view")) return "pemilik/repo\n";
    if (text.startsWith("variable get")) return `${state.gates[args[2]]}\n`;
    if (text.startsWith("variable set")) {
      const value = args.at(-1);
      return write(`${args[2]}=${value.startsWith("permit:") ? "izin" : value}`, () => {
        state.gates[args[2]] = value;
      });
    }
    if (text.startsWith("workflow run"))
      return write("dispatch", () => state.onStart(state, field(args, "request")));
    if (text.startsWith("run rerun"))
      return write(`rerun ${args.at(-1)}`, () => state.onStart(state));
    if (text.startsWith("run view")) return state.log ?? "";
    if (args[1] === "-X") {
      const path = args[3];
      if (path.endsWith("git/tags")) {
        state.tags += 1;
        return `tag${state.tags}\n`;
      }
      if (args[2] === "POST")
        // Seperti GitHub: ref yang sudah ada ditolak, dan yang berhasil hanya satu.
        return write("klaim", () => {
          const ref = field(args, "ref");
          if (state.refs[ref]) return null;
          state.refs[ref] = field(args, "sha");
          return ref;
        });
      return write("lepas", () => {
        delete state.refs[path.replace("repos/pemilik/repo/git/", "")];
      });
    }
    const [, path, , filter] = args;
    if (path.includes("matching-refs"))
      return state.refs[path.replace("repos/pemilik/repo/git/matching-refs/", "refs/")] ?? "none";
    if (path.includes("deployment-branch-policies")) return state.environment;
    if (path.includes("/branches/")) return state.heads[path.split("/").at(-1)];
    if (path.includes("/jobs")) return JSON.stringify(state.deployJob);
    const found = path.match(/actions\/runs\/(\d+)$/);
    if (found)
      return JSON.stringify(
        [state.ci, ...state.releases].find(({ id }) => id === Number(found[1])) ?? null,
      );
    if (path.includes("deploy-production.yml")) {
      const wanted = filter.match(/endswith\("(.+?)"\)/)?.[1];
      if (!wanted) return JSON.stringify(state.releases[0]);
      return JSON.stringify(
        state.releases.filter(({ title }) => title.endsWith(wanted)).map(({ id }) => id),
      );
    }
    if (path.includes("ci.yml"))
      return filter.includes("{id") ? JSON.stringify(state.ci) : state.ci.conclusion;
    throw new Error(`Tidak dikenal: ${text}`);
  };
  return { client: createClient(run), run, state, calls };
}
const PASSED = [{ name: "Run node scripts/check-release.mjs", conclusion: "success" }];
const CLAIM = "refs/tags/deploy-claim/production";
/** Run milik permintaan itu muncul dan selesai dengan hasil tertentu. */
const releasing =
  (conclusion, id = 21) =>
  (current, request) => {
    current.releases.unshift({
      id,
      title: TITLE(request),
      status: "completed",
      conclusion,
      run_attempt: 1,
    });
    current.deployJob = { id: 31, status: "completed", conclusion, steps: PASSED };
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

test("ditolak bila klaim dipegang orang lain, atau workflow-nya belum mengenal izin", () => {
  for (const environment of ["development", "production"]) {
    const refs = { [`refs/tags/deploy-claim/${environment}`]: "tag9" };
    assert.match(problemsOf({ refs }, environment).join(), /memegang klaim/);
    assert.match(
      problemsOf({ workflow: "vars.X == 'true'" }, environment).join(),
      /langkah manual/,
    );
  }
});

test("production: ditolak bila ada rilis berjalan, CI gagal, atau Environment terbuka", () => {
  const releases = [{ id: 20, title: "", status: "in_progress", conclusion: null, run_attempt: 1 }];
  assert.match(problemsOf({ releases }, "production").join(), /Ada rilis lain/);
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
  assert.equal(await start(client, "development", SHA, { source }, wait), 10);
  assert.equal(polls, 3);
  assert.deepEqual(calls, ["rerun 30"]);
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
  const mine = takeClaim(client, "production", SHA, "satu");
  assert.ok(mine);
  assert.equal(takeClaim(other, "production", SHA, "dua"), null);
  assert.equal(dropClaim(other, "production", "tag2"), false);
  assert.equal(state.refs[CLAIM], mine);
  assert.ok(takeClaim(other, "development", SHA, "tiga"));
  assert.equal(dropClaim(client, "production", mine), true);
  assert.ok(takeClaim(other, "production", SHA, "empat"));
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
  const foreign = { title: TITLE("manual"), status: "completed", conclusion: "success" };
  const { client, state } = fake();
  let polls = 0;
  const wait = async () => {
    polls += 1;
    if (polls === 1) state.releases.unshift({ ...foreign, id: 98, run_attempt: 1 });
    if (polls === 3) {
      releasing("failure", 97)(state, "milikku");
      state.releases.unshift({ ...foreign, id: 99, run_attempt: 1 });
    }
  };
  const id = await start(client, "production", SHA, { request: "milikku" }, wait);
  assert.deepEqual([id, polls], [97, 3]);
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
  assert.equal(await start(lost.client, "production", SHA, { request: "satu" }, noWait), 21);
  await assert.rejects(
    start(lost.client, "production", SHA, { request: "dua" }, noWait),
    /menolak memulai/,
  );
});

test("hasil diambil dari job pemasangannya: run yang lulus karena job terlewat bukan keberhasilan", async () => {
  const { client, state } = fake();
  assert.equal(await finish(client, "development", 10, noWait), "skipped");
  state.deployJob.conclusion = "success";
  assert.equal(await finish(client, "development", 10, noWait), "success");
  state.ci.conclusion = "failure";
  assert.equal(await finish(client, "development", 10, noWait), "failure");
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
  state.releases[0].status = "in_progress";
  const wait = async () => {
    Object.assign(state.releases[0], { status: "completed", conclusion: "failure" });
    state.deployJob.conclusion = "failure";
  };
  assert.equal(await finish(client, "production", 20, wait), "failure");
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
async function command(t, args, change, version = "1234567", shared = fake(change)) {
  const lines = [];
  t.mock.method(console, "log", (line) => lines.push(line));
  const { client, state, calls } = shared;
  const fetchHealth = async () =>
    Response.json({ data: { version: typeof version === "function" ? version() : version } });
  const code = await main(args, { client, fetchHealth, wait: noWait }).finally(() =>
    t.mock.restoreAll(),
  );
  return { code, output: lines.join("\n"), state, calls };
}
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

const RUN = ["run", "production", SHA, domain("production")];

test("perintah run production: klaim, izin, satu dispatch, sakelar mati, hasil apa adanya", async (t) => {
  for (const conclusion of ["success", "failure"]) {
    let request = "";
    const { code, output, state, calls } = await command(t, RUN, {
      onStart: (current, sent) => {
        request = sent;
        assert.equal(permitProblem(current.gates.DEPLOY_PRODUCTION, SHA, sent), null);
        releasing(conclusion)(current, sent);
      },
      log: "2026-01-01T00:00:04Z Current Version ID: 5db81f8d-497b",
    });
    assert.match(request, /^[0-9a-f]{32}$/);
    assert.equal(code, conclusion === "success" ? 0 : 1);
    const steps = ["klaim", "DEPLOY_PRODUCTION=izin", "dispatch", "DEPLOY_PRODUCTION=false"];
    // Yang gagal tetap memegang klaim, supaya tidak diulang sebelum penyebabnya diketahui.
    assert.deepEqual(calls, conclusion === "success" ? [...steps, "lepas"] : steps);
    assert.equal(CLAIM in state.refs, conclusion === "failure");
    assert.equal(state.gates.DEPLOY_PRODUCTION, "false");
    assert.match(output, new RegExp(`Hasil: ${conclusion}`));
    assert.match(output, /Versi Worker: 5db81f8d-497b/);
    assert.equal(/Jangan Re-run/.test(output), conclusion === "failure");
  }
});

test("perintah run development: izinnya untuk percobaan run berikutnya, lalu klaim dilepas", async (t) => {
  const args = ["run", "development", SHA, domain("development")];
  const { code, state, calls } = await command(t, args, {
    onStart: (current) => {
      const gate = current.gates.DEPLOY_STAGING;
      assert.equal(permitProblem(gate, SHA, attemptRequest(10, 2)), null);
      current.ci = { ...current.ci, run_attempt: 2 };
      current.deployJob = { ...current.deployJob, conclusion: "success", steps: [] };
    },
  });
  assert.equal(code, 0);
  assert.deepEqual(calls, [
    "klaim",
    "DEPLOY_STAGING=izin",
    "rerun 30",
    "DEPLOY_STAGING=false",
    "lepas",
  ]);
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
  const rival = await command(t, RUN, {}, "1234567", second);
  assert.equal(rival.code, 1);
  assert.match(rival.output, /baru saja mengambil klaim/);
  assert.equal(first.calls.includes("dispatch"), false);
  assert.equal(first.state.gates.DEPLOY_PRODUCTION, "false");
  assert.ok(first.state.refs[CLAIM]);
});

test("rilis lain yang selesai tepat sebelum klaim membatalkan permintaan ini", async (t) => {
  const versions = ["1234567", "aaaaaaa"];
  const { code, calls, output, state } = await command(t, RUN, {}, () => versions.shift());
  assert.equal(code, 1);
  assert.deepEqual(calls, ["klaim", "lepas"]);
  assert.match(output, /sudah terpasang/);
  assert.deepEqual(state.refs, {});
});

test("sakelar yang tidak bisa diisi melepas klaim; yang tidak bisa dimatikan dilaporkan", async (t) => {
  const blocked = fake({ refuse: (label) => label === "DEPLOY_PRODUCTION=izin" });
  await assert.rejects(command(t, RUN, {}, "1234567", blocked), /tidak bisa diisi/);
  assert.equal(blocked.calls.includes("dispatch"), false);
  assert.deepEqual(blocked.state.refs, {});

  const stuck = await command(t, RUN, {
    onStart: releasing("success"),
    refuse: (label) => label === "DEPLOY_PRODUCTION=false",
  });
  assert.match(stuck.output, /PERHATIAN: DEPLOY_PRODUCTION belum kembali false/);
  assert.equal(stuck.calls.filter((call) => call === "DEPLOY_PRODUCTION=false").length, 5);
  assert.notEqual(stuck.state.gates.DEPLOY_PRODUCTION, "true");
});
