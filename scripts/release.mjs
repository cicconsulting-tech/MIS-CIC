// Satu perintah untuk langkah pemasangan yang berulang. Dijalankan pemilik proyek dari komputernya:
//
//   pnpm release check <development|production> <SHA 40 huruf>
//   pnpm release run   <development|production> <SHA 40 huruf> <alamat lingkungan itu>
//
// `check` hanya membaca. `run` memeriksa hal yang sama, mengambil klaim eksklusif, mengisi sakelar
// dengan izin sekali pakai (deploy-permit.mjs), memulai pemasangan satu kali, lalu mengembalikan
// sakelar ke `false`. Bila proses ini mati, izinnya kedaluwarsa sendiri dan klaimnya menahan percobaan
// berikutnya. Syaratnya tetap diperiksa workflow, dan backup, latihan migration, serta izin tertulis
// tetap di PRODUCTION_RUNBOOK.
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  CONFIRMATION,
  RELEASE_RUNS,
  readRelease,
  releaseProblems,
  runCommand,
  runsOf,
} from "./check-release.mjs";
import { parseConfig, TARGETS, targetProblems } from "./deploy-config.mjs";
import { attemptRequest, createPermit } from "./deploy-permit.mjs";

const PLANS = {
  development: { gate: "DEPLOY_STAGING", workflow: "ci.yml", branch: "development" },
  production: { gate: "DEPLOY_PRODUCTION", workflow: "deploy-production.yml", branch: "main" },
};
const GATES = Object.values(PLANS).map(({ gate }) => gate);
const DEPLOY_JOB = { development: "Deploy ke development", production: "Rilis ke production" };
/** Langkah terakhir yang masih membaca sakelar. Sesudahnya sakelar aman dimatikan. */
const LAST_GATED_STEP = { development: "check-target.mjs", production: "check-release.mjs" };

const SIGNALS = ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"];
/** Tag penanda klaim. Membuat ref adalah satu operasi di GitHub: hanya satu pemanggil yang berhasil. */
const claimRef = (environment) => `tags/deploy-claim/${environment}`;
const POLL = 3_000;
const START_LIMIT = 5 * 60_000;
const UNSURE_LIMIT = 30_000;
const FINISH_LIMIT = 20 * 60_000;

/** Pembaca GitHub dan Git. Yang tidak terbaca menjadi null, dan dianggap belum terpenuhi. */
export function createClient(run = runCommand) {
  const repo = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  const name = repo?.trim() ?? "";
  const gh = (...args) => run("gh", args)?.trim() ?? null;
  const api = (path, filter) => gh("api", `repos/${name}/${path}`, "--jq", filter);
  const post = (path, filter, fields) =>
    gh(
      ...["api", "-X", "POST", `repos/${name}/${path}`, "--jq", filter],
      ...Object.entries(fields).flatMap(([key, value]) => ["-f", `${key}=${value}`]),
    );
  const json = (path, filter) => {
    const text = api(path, filter);
    return text ? JSON.parse(text) : null;
  };
  return {
    name,
    run,
    gate: (gate) => gh("variable", "get", gate, "-R", name),
    setGate: (gate, value) => gh("variable", "set", gate, "-R", name, "--body", value) !== null,
    head: (branch) => api(`branches/${branch}`, ".commit.sha"),
    latestRun: (workflow, query = "") =>
      json(
        `actions/workflows/${workflow}/runs?per_page=1${query}`,
        ".workflow_runs[0] // empty | {id, status, conclusion, run_attempt}",
      ),
    runState: (id) => json(`actions/runs/${id}`, "{id, status, conclusion, run_attempt}"),
    job: (id, title) =>
      json(
        `actions/runs/${id}/jobs?filter=latest`,
        `.jobs[] | select(.name == "${title}") | {id, status, conclusion, steps: [.steps[] | {name, conclusion}]}`,
      ),
    dispatch: (workflow, ...fields) =>
      gh("workflow", "run", workflow, "-R", name, "--ref", "main", ...fields) !== null,
    rerunJob: (id) => gh("run", "rerun", "-R", name, "--job", String(id)) !== null,
    log: (id) => run("gh", ["run", "view", String(id), "-R", name, "--log"], 180_000) ?? "",
    /** ID semua run milik permintaan itu, atau null bila tidak terbaca. */
    requestRuns: (request) => json(RELEASE_RUNS, `[${runsOf(request)}]`),
    /** Pemegang klaim, "none" bila bebas, atau null bila tidak terbaca. */
    claimHolder: (environment) =>
      api(
        `git/matching-refs/${claimRef(environment)}`,
        `[.[] | select(.ref == "refs/${claimRef(environment)}") | .object.sha] | first // "none"`,
      ),
    createClaim: (environment, sha, note) => {
      const tag = post("git/tags", ".sha", {
        tag: claimRef(environment).replace("tags/", ""),
        message: note,
        object: sha,
        type: "commit",
      });
      if (tag) post("git/refs", ".ref", { ref: `refs/${claimRef(environment)}`, sha: tag });
      return tag;
    },
    deleteClaim: (environment) =>
      gh("api", "-X", "DELETE", `repos/${name}/git/refs/${claimRef(environment)}`),
    git: (...args) => run("git", args)?.trim() ?? null,
  };
}

const CLAIM_HELP = (client, environment) =>
  `Periksa run terakhirnya dulu. Bila sudah pasti berhenti: gh api -X DELETE repos/${client.name}/git/refs/${claimRef(environment)}`;

/**
 * Semua yang kurang, disebut sekaligus. Kosong berarti boleh dipasang. `claim` diisi klaim sendiri saat
 * diperiksa ulang sesudah mengambilnya.
 */
export function readiness(client, environment, sha, confirmation, claim = "none") {
  const plan = PLANS[environment];
  if (!plan) return { problems: [`Lingkungan ${environment} tidak dikenal.`] };
  if (!/^[0-9a-f]{40}$/.test(sha ?? ""))
    return { problems: ["Commit harus ditulis lengkap, 40 karakter."] };
  if (!client.name) return { problems: ["GitHub tidak terbaca. Jalankan `gh auth status`."] };

  const problems = [];
  for (const gate of GATES) {
    const value = client.gate(gate);
    if (value !== "false")
      problems.push(`${gate} harus false, sekarang ${value ?? "tak terbaca"}.`);
  }
  const holder = client.claimHolder(environment);
  if (holder !== claim)
    problems.push(
      holder === null || holder === "none"
        ? "Klaim rilis tidak terbaca."
        : `Rilis lain memegang klaim, atau terputus sebelum selesai. ${CLAIM_HELP(client, environment)}`,
    );
  // Tanpa ini sakelarnya tidak dikenali dan job pasangnya terlewat.
  if (!client.git("show", `${sha}:.github/workflows/${plan.workflow}`)?.includes("'permit:{0}:'"))
    problems.push("Workflow di commit ini belum mengenal izin sekali pakai. Pakai langkah manual.");
  // Commit lama tidak boleh dipasang di atas database yang mungkin sudah lebih baru.
  const head = client.head(plan.branch);
  if (head !== sha)
    problems.push(`Ujung ${plan.branch} adalah ${head ?? "tak terbaca"}, bukan commit ini.`);
  if (confirmation !== TARGETS[environment].domain)
    problems.push(`Konfirmasi harus persis ${TARGETS[environment].domain}.`);

  if (environment === "production") {
    const latest = client.latestRun(plan.workflow);
    if (latest && latest.status !== "completed") problems.push("Ada rilis lain yang berjalan.");
    // Pemeriksaan yang sama dengan workflow. Sakelarnya diperiksa di atas, dalam keadaan mati.
    problems.push(
      ...releaseProblems(
        readRelease(
          {
            COMMIT: sha,
            CONFIRMATION,
            GATE: "true",
            GITHUB_REF: "refs/heads/main",
            GITHUB_REPOSITORY: client.name,
          },
          client.run,
        ),
      ),
    );
    return { problems };
  }

  const ci = client.latestRun(plan.workflow, `&head_sha=${sha}&branch=development&event=push`);
  if (ci?.status !== "completed" || ci.conclusion !== "success")
    problems.push("CI commit itu di development belum lulus.");
  const job = ci && client.job(ci.id, DEPLOY_JOB.development);
  if (ci && job?.conclusion !== "skipped")
    problems.push("Commit itu sudah pernah dipasang atau sedang dipasang. Jangan diulang.");
  const text = client.git("show", `${sha}:apps/api/wrangler.jsonc`);
  const files = client.git("ls-tree", "--name-only", sha, "apps/api/");
  if (!text) problems.push("Commit itu tidak ada di komputer ini. Jalankan `git fetch origin`.");
  else problems.push(...targetProblems(parseConfig(text), environment, (files ?? "").split("\n")));
  return { problems, source: ci && job ? { runId: ci.id, attempt: ci.run_attempt, job } : null };
}

export const liveProblem = (version, sha) =>
  version !== null && sha.startsWith(version)
    ? "Commit ini sudah terpasang. Jangan diulang."
    : null;

/** Versi yang sedang melayani, dan migration yang akan ditambahkan di atasnya. */
export async function pendingChanges(client, environment, sha, request = fetch) {
  const url = `https://${TARGETS[environment].domain}/api/v1/health`;
  const version = await request(url, { signal: AbortSignal.timeout(10_000) })
    .then((response) => response.json())
    .then(({ data }) => data.version)
    .catch(() => null);
  if (!/^[0-9a-f]{7}$/.test(version ?? "")) return { version: null, migrations: null };
  const added = client.git("diff", "--name-only", version, sha, "--", "database/migrations");
  return { version, migrations: added === null ? null : added.split("\n").filter(Boolean) };
}

/**
 * Mengambil hak memasang di lingkungan itu, atau null bila dipegang orang lain. Hasilnya selalu dibaca
 * ulang: jawaban yang hilang di jalan tidak boleh dianggap gagal ataupun berhasil.
 */
export function takeClaim(client, environment, sha, request) {
  const tag = client.createClaim(environment, sha, `${request} ${new Date().toISOString()}`);
  return tag && client.claimHolder(environment) === tag ? tag : null;
}

/** Hanya klaim sendiri yang dilepas. */
export function dropClaim(client, environment, claim) {
  if (client.claimHolder(environment) === claim) client.deleteClaim(environment);
  return client.claimHolder(environment) === "none";
}

/**
 * Sakelar berisi izin sekali pakai selama `work` berjalan, lalu dikembalikan ke `false`. Keamanannya
 * tidak bergantung pada pengembalian itu: izin yang tertinggal ditolak GitHub Actions untuk commit lain,
 * run lain, atau sesudah kedaluwarsa.
 */
export async function withPermit(client, gate, permit, work, wait = sleep) {
  const off = async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      client.setGate(gate, "false");
      if (client.gate(gate) === "false") return true;
      await wait(2_000);
    }
    return false;
  };
  // Ctrl+C tidak menjalankan `finally`, jadi sakelarnya dimatikan di sini sebelum keluar.
  const interrupted = () => {
    client.setGate(gate, "false");
    console.log(
      `Dihentikan. ${gate}: ${client.gate(gate)}. Pemasangan yang sudah mulai tetap jalan, dan klaimnya tetap dipegang.`,
    );
    process.exit(130);
  };
  for (const signal of SIGNALS) process.on(signal, interrupted);
  try {
    if (!client.setGate(gate, permit) || client.gate(gate) !== permit)
      throw new Error(`${gate} tidak bisa diisi izin sekali pakai.`);
    return await work();
  } finally {
    if (!(await off()))
      console.log(
        `PERHATIAN: ${gate} belum kembali false. Izinnya hanya untuk run ini dan mati sendiri dalam 10 menit. Ubah ke false di GitHub.`,
      );
    for (const signal of SIGNALS) process.off(signal, interrupted);
  }
}

/** Memulai tepat satu pemasangan, lalu menunggu sampai sakelar tidak dibaca lagi. */
export async function start(client, environment, sha, { request, source }, wait = sleep) {
  const plan = PLANS[environment];
  const started =
    environment === "production"
      ? client.dispatch(
          plan.workflow,
          ...["-f", `commit=${sha}`, "-f", `confirmation=${CONFIRMATION}`],
          ...["-f", `request=${request}`],
        )
      : client.rerunJob(source.job.id);

  // Jawaban yang gagal belum tentu berarti tidak mulai, jadi run-nya tetap dicari.
  const limit = started ? START_LIMIT : UNSURE_LIMIT;
  let id = source?.runId ?? null;
  for (let waited = 0; waited < limit; waited += POLL) {
    await wait(POLL);
    if (id === null) {
      // Hanya run dengan nomor permintaan ini. Run terbaru bisa milik orang lain.
      const runs = client.requestRuns(request) ?? [];
      if (runs.length > 1)
        throw new Error(`Ada ${runs.length} run untuk satu permintaan. Periksa.`);
      if (runs.length === 0) continue;
      id = runs[0];
    }
    const state = client.runState(id);
    // Sebelum percobaan barunya tercatat, GitHub masih menjawab hasil percobaan lama.
    if (!state || (source && state.run_attempt <= source.attempt)) continue;
    const step = client
      .job(id, DEPLOY_JOB[environment])
      ?.steps.find(({ name }) => name.includes(LAST_GATED_STEP[environment]));
    if (step?.conclusion === "success" || state.status === "completed") return id;
  }
  throw new Error(
    started
      ? `Pemasangan belum berjalan dalam 5 menit. Periksa run ${id ?? "di tab Actions"}.`
      : "GitHub menolak memulai pemasangan, dan tidak ada run miliknya. Periksa tab Actions.",
  );
}

/** Hasil job pemasangannya. Run yang lulus karena job itu terlewat bukan pemasangan yang berhasil. */
export async function finish(client, environment, id, wait = sleep) {
  for (let waited = 0; waited < FINISH_LIMIT; waited += POLL) {
    const state = client.runState(id);
    if (state?.status === "completed") {
      const job = client.job(id, DEPLOY_JOB[environment])?.conclusion ?? "tidak terbaca";
      return state.conclusion === "success" || job !== "success" ? job : state.conclusion;
    }
    await wait(POLL);
  }
  return "belum selesai";
}

/** Baris log yang dibutuhkan catatan rilis. Isi lain, termasuk pengaturan, tidak ditampilkan. */
export const evidence = (log) =>
  [
    ["Titik pemulihan D1", /current bookmark is '([0-9a-f-]+)'/],
    ["Migration", /(\d{4}_\w+\.sql)\s*│\s*✅/g],
    ["Versi Worker", /Current Version ID: ([0-9a-f-]+)/],
    ["Kesiapan", /(Deployment siap: .+)/],
    ["Smoke test", /Z ((?:OK|GAGAL|LEWAT) .+)/g],
  ].flatMap(([label, pattern]) => {
    const found = pattern.global ? [...log.matchAll(pattern)] : [log.match(pattern)];
    return found.filter(Boolean).map((match) => `${label}: ${match[1].trim()}`);
  });

/** `client`, `request`, dan `wait` hanya diganti di test. */
export async function main(
  [action, environment, sha, confirmation],
  { client = createClient(), fetchHealth = fetch, wait = sleep } = {},
) {
  if (!["check", "run"].includes(action) || !Object.hasOwn(PLANS, environment ?? "")) {
    console.log("Pemakaian: pnpm release <check|run> <development|production> <SHA> [alamat]");
    return 1;
  }
  client.git("fetch", "--quiet", "origin");
  const wanted = action === "check" ? TARGETS[environment].domain : confirmation;
  const { problems, source } = readiness(client, environment, sha, wanted);
  if (/^[0-9a-f]{40}$/.test(sha ?? "")) {
    const { version, migrations } = await pendingChanges(client, environment, sha, fetchHealth);
    const live = liveProblem(version, sha);
    if (live) problems.push(live);
    console.log(`Terpasang sekarang: ${version ?? "tidak terbaca"}`);
    if (migrations === null) console.log("Migration baru: tidak terbaca; anggap ada.");
    else console.log(`Migration baru: ${migrations.join(", ") || "tidak ada"}`);
    if (environment === "production" && migrations?.length !== 0)
      console.log("Backup dan latihan migration wajib lulus dulu (PRODUCTION_RUNBOOK bagian 13).");
  }
  for (const problem of problems) console.log(`KURANG ${problem}`);
  if (problems.length > 0) return 1;
  console.log("Syarat yang bisa diperiksa dari sini terpenuhi.");
  if (action === "check") return 0;

  const request =
    environment === "production"
      ? randomUUID().replaceAll("-", "")
      : attemptRequest(source.runId, source.attempt + 1);
  const claim = takeClaim(client, environment, sha, request);
  if (!claim) {
    console.log(
      `KURANG Rilis lain baru saja mengambil klaim, atau klaimnya tidak terbaca. Tidak ada yang dipasang. ${CLAIM_HELP(client, environment)}`,
    );
    return 1;
  }
  let keepClaim = false;
  try {
    // Rilis lain bisa selesai di antara pemeriksaan pertama dan klaim ini.
    const again = readiness(client, environment, sha, wanted, claim).problems;
    const { version } = await pendingChanges(client, environment, sha, fetchHealth);
    const live = liveProblem(version, sha);
    if (live) again.push(live);
    if (again.length > 0) {
      for (const problem of again) console.log(`KURANG ${problem}`);
      return 1;
    }
    const id = await withPermit(
      client,
      PLANS[environment].gate,
      createPermit(sha, request),
      () => {
        keepClaim = true;
        return start(client, environment, sha, { request, source }, wait);
      },
      wait,
    );
    console.log(`Berjalan: https://github.com/${client.name}/actions/runs/${id}.`);
    const conclusion = await finish(client, environment, id, wait);
    for (const line of evidence(client.log(id))) console.log(line);
    console.log(`Hasil: ${conclusion}`);
    if (conclusion === "success") {
      keepClaim = false;
      return 0;
    }
  } finally {
    // Yang gagal atau tidak diketahui hasilnya tetap memegang klaim, supaya tidak diulang begitu saja.
    if (keepClaim) console.log(`Klaim rilis tetap dipegang. ${CLAIM_HELP(client, environment)}`);
    else if (!dropClaim(client, environment, claim))
      console.log(`Klaim rilis belum terlepas. ${CLAIM_HELP(client, environment)}`);
  }
  console.log(
    "Jangan Re-run. Bila Versi Worker tertulis di atas, kandidat sudah terpasang tetapi belum tervalidasi.",
  );
  return 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.log(`GAGAL ${error.message}`);
    process.exitCode = 1;
  }
}
