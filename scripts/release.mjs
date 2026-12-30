// Satu perintah untuk langkah pemasangan yang berulang. Dijalankan pemilik proyek dari komputernya:
//
//   pnpm release check <development|production> <SHA 40 huruf>
//   pnpm release run   <development|production> <SHA 40 huruf> <alamat lingkungan itu>
//
// `check` hanya membaca. `run` memeriksa hal yang sama, menyalakan sakelar, memulai pemasangan satu
// kali, dan selalu mengembalikan sakelar ke `false`. Tidak ada gerbang yang dilewati: syaratnya tetap
// diperiksa workflow, dan backup, latihan migration, serta izin tertulis tetap di PRODUCTION_RUNBOOK.
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { CONFIRMATION, readRelease, releaseProblems, runCommand } from "./check-release.mjs";
import { parseConfig, TARGETS, targetProblems } from "./deploy-config.mjs";

const PLANS = {
  development: { gate: "DEPLOY_STAGING", workflow: "ci.yml", branch: "development" },
  production: { gate: "DEPLOY_PRODUCTION", workflow: "deploy-production.yml", branch: "main" },
};
const GATES = Object.values(PLANS).map(({ gate }) => gate);
const DEPLOY_JOB = { development: "Deploy ke development", production: "Rilis ke production" };
/** Langkah terakhir yang masih membaca sakelar. Sesudahnya sakelar aman dimatikan. */
const LAST_GATED_STEP = { development: "check-target.mjs", production: "check-release.mjs" };

const SIGNALS = ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"];
const POLL = 3_000;
const START_LIMIT = 5 * 60_000;
const FINISH_LIMIT = 20 * 60_000;

/** Pembaca GitHub dan Git. Yang tidak terbaca menjadi null, dan dianggap belum terpenuhi. */
export function createClient(run = runCommand) {
  const repo = run("gh", ["repo", "view", "--json", "nameWithOwner", "--jq", ".nameWithOwner"]);
  const name = repo?.trim() ?? "";
  const gh = (...args) => run("gh", args)?.trim() ?? null;
  const api = (path, filter) => gh("api", `repos/${name}/${path}`, "--jq", filter);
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
    log: (id) => gh("run", "view", String(id), "-R", name, "--log") ?? "",
    git: (...args) => run("git", args)?.trim() ?? null,
  };
}

/** Semua yang kurang, disebut sekaligus. Kosong berarti boleh dipasang. */
export function readiness(client, environment, sha, confirmation) {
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
 * Sakelar hanya menyala selama `work` berjalan. Dimatikan juga bila gagal, dan dibaca ulang: sakelar
 * yang tertinggal menyala memasang setiap penggabungan berikutnya.
 */
export async function withGate(client, gate, work, wait = sleep) {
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
      `Dihentikan. ${gate}: ${client.gate(gate)}. Pemasangan yang sudah mulai tetap jalan.`,
    );
    process.exit(130);
  };
  for (const signal of SIGNALS) process.on(signal, interrupted);
  let failure = null;
  let result;
  try {
    if (!client.setGate(gate, "true") || client.gate(gate) !== "true")
      throw new Error(`${gate} tidak bisa dinyalakan.`);
    result = await work();
  } catch (error) {
    failure = error;
  }
  const isOff = await off();
  for (const signal of SIGNALS) process.off(signal, interrupted);
  if (!isOff)
    throw new Error(`BAHAYA: ${gate} belum kembali false. Matikan sekarang di GitHub.`, {
      cause: failure,
    });
  if (failure) throw failure;
  return result;
}

/** Memulai tepat satu pemasangan, lalu menunggu sampai sakelar tidak dibaca lagi. */
export async function start(client, environment, sha, source, wait = sleep) {
  const plan = PLANS[environment];
  const before = client.latestRun(plan.workflow)?.id;
  const started =
    environment === "production"
      ? client.dispatch(plan.workflow, "-f", `commit=${sha}`, "-f", `confirmation=${CONFIRMATION}`)
      : client.rerunJob(source.job.id);
  if (!started) throw new Error("GitHub menolak memulai pemasangan. Belum ada yang berubah.");

  let id = source?.runId ?? null;
  for (let waited = 0; waited < START_LIMIT; waited += POLL) {
    await wait(POLL);
    if (id === null) {
      const latest = client.latestRun(plan.workflow);
      if (latest && latest.id !== before) id = latest.id;
      else continue;
    }
    const state = client.runState(id);
    // Sebelum percobaan barunya tercatat, GitHub masih menjawab hasil percobaan lama.
    if (!state || (source && state.run_attempt <= source.attempt)) continue;
    const step = client
      .job(id, DEPLOY_JOB[environment])
      ?.steps.find(({ name }) => name.includes(LAST_GATED_STEP[environment]));
    if (step?.conclusion === "success" || state.status === "completed") return id;
  }
  throw new Error(`Pemasangan belum berjalan dalam 5 menit. Periksa run ${id ?? "terbaru"}.`);
}

export async function finish(client, id, wait = sleep) {
  for (let waited = 0; waited < FINISH_LIMIT; waited += POLL) {
    const state = client.runState(id);
    if (state?.status === "completed") return state.conclusion;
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
  { client = createClient(), request = fetch, wait = sleep } = {},
) {
  if (!["check", "run"].includes(action) || !Object.hasOwn(PLANS, environment ?? "")) {
    console.log("Pemakaian: pnpm release <check|run> <development|production> <SHA> [alamat]");
    return 1;
  }
  client.git("fetch", "--quiet", "origin");
  const wanted = action === "check" ? TARGETS[environment].domain : confirmation;
  const { problems, source } = readiness(client, environment, sha, wanted);
  if (/^[0-9a-f]{40}$/.test(sha ?? "")) {
    const { version, migrations } = await pendingChanges(client, environment, sha, request);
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

  const id = await withGate(
    client,
    PLANS[environment].gate,
    () => start(client, environment, sha, source, wait),
    wait,
  );
  console.log(
    `Berjalan: https://github.com/${client.name}/actions/runs/${id}. Sakelar sudah false.`,
  );
  const conclusion = await finish(client, id, wait);
  for (const line of evidence(client.log(id))) console.log(line);
  console.log(`Hasil: ${conclusion}`);
  if (conclusion === "success") return 0;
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
