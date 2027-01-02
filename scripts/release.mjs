// Satu perintah untuk langkah pemasangan yang berulang. Dijalankan pemilik proyek dari komputernya:
//
//   pnpm release check   <development|production> <SHA 40 huruf>
//   pnpm release run     <development|production> <SHA 40 huruf> <alamat lingkungan itu>
//   pnpm release recover <development|production> <SHA 40 huruf> <alamat lingkungan itu>
//
// `check` hanya membaca. `run` memeriksa hal yang sama, mengambil klaim eksklusif, mengisi sakelar
// dengan izin sekali pakai (deploy-permit.mjs), memulai pemasangan satu kali, lalu mengembalikan
// sakelar ke `false`. `recover` melepas klaim yang tertinggal, hanya bila hasil pemasangannya pasti
// (release-state.mjs); ia tidak pernah memasang. Syaratnya tetap diperiksa workflow, dan backup,
// latihan migration, serta izin tertulis tetap di PRODUCTION_RUNBOOK.
import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { CONFIRMATION, conditionProblems, readRelease } from "./check-release.mjs";
import { parseConfig, TARGETS, targetProblems } from "./deploy-config.mjs";
import { attemptRequest, createPermit, installedVersion } from "./deploy-permit.mjs";
import {
  closeGate,
  createClient,
  dropClaim,
  observe,
  PLANS,
  settleClaim,
} from "./release-state.mjs";

const GATES = Object.values(PLANS).map(({ gate }) => gate);
/** Langkah terakhir yang memeriksa izin. Ada di kedua workflow; sesudahnya sakelar aman dimatikan. */
export const LAST_GATED_STEP = "Pastikan izin dan klaim masih aktif";

const SIGNALS = ["SIGINT", "SIGTERM", "SIGBREAK", "SIGHUP"];
const POLL = 3_000;
const START_LIMIT = 10 * 60_000;
const UNSURE_LIMIT = 30_000;
const FINISH_LIMIT = 20 * 60_000;

const nonce = () => randomUUID().replaceAll("-", "");
const recoverHelp = (environment, sha) =>
  `Sesudah run-nya selesai: pnpm release recover ${environment} ${sha} ${TARGETS[environment].domain}`;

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
        : "Rilis lain memegang klaim, atau terputus sebelum selesai. Lihat DEPLOYMENT_STRATEGY bagian 2.",
    );
  // Workflow yang lebih lama tidak memeriksa klaim.
  if (!client.git("show", `${sha}:.github/workflows/${plan.workflow}`)?.includes(LAST_GATED_STEP))
    problems.push("Workflow di commit ini belum memeriksa izin dan klaim.");
  // Commit lama tidak boleh dipasang di atas database yang mungkin sudah lebih baru.
  const head = client.head(plan.branch);
  if (head !== sha)
    problems.push(`Ujung ${plan.branch} adalah ${head ?? "tak terbaca"}, bukan commit ini.`);
  if (confirmation !== TARGETS[environment].domain)
    problems.push(`Konfirmasi harus persis ${TARGETS[environment].domain}.`);
  if (client.activeRuns(plan)?.length !== 0)
    problems.push("Ada run lain yang berjalan, atau daftarnya tidak terbaca.");

  if (environment === "production") {
    // Pemeriksaan yang sama dengan workflow, kecuali izin dan klaim yang memang belum dibuat.
    const release = readRelease(
      {
        COMMIT: sha,
        CONFIRMATION,
        GITHUB_REF: "refs/heads/main",
        GITHUB_REPOSITORY: client.name,
      },
      client.run,
    );
    problems.push(...conditionProblems(release));
    return { problems };
  }

  const ci = client.latestRun(plan.workflow, `&head_sha=${sha}&branch=development&event=push`);
  if (ci?.status !== "completed" || ci.conclusion !== "success")
    problems.push("CI commit itu di development belum lulus.");
  const job = ci && client.job(ci.id, ci.run_attempt, plan.job);
  if (ci && job?.conclusion !== "skipped")
    problems.push("Commit itu sudah pernah dipasang atau sedang dipasang. Jangan diulang.");
  const text = client.git("show", `${sha}:apps/api/wrangler.jsonc`);
  const files = client.git("ls-tree", "--name-only", sha, "apps/api/");
  if (!text) problems.push("Commit itu tidak ada di komputer ini. Jalankan `git fetch origin`.");
  else problems.push(...targetProblems(parseConfig(text), environment, (files ?? "").split("\n")));
  return { problems, source: ci && job ? { runId: ci.id, attempt: ci.run_attempt, job } : null };
}

/** Versi yang sedang melayani, dan migration yang akan ditambahkan di atasnya. */
export async function pendingChanges(client, environment, sha, request = fetch) {
  const version = await installedVersion(environment, request);
  if (!version) return { version: null, migrations: null };
  const added = client.git("diff", "--name-only", version, sha, "--", "database/migrations");
  return { version, migrations: added === null ? null : added.split("\n").filter(Boolean) };
}

/** Tanpa versi yang pasti, tidak ada yang tahu apakah commit ini sudah terpasang. */
export function installedProblem({ version, migrations }, sha) {
  if (!version) return "Versi terpasang tidak bisa dipastikan. Pemasangan dihentikan.";
  if (sha.startsWith(version)) return "Commit ini sudah terpasang. Jangan diulang.";
  return migrations ? null : `Versi terpasang ${version} bukan commit yang dikenal di sini.`;
}

/**
 * Mengambil hak memasang di lingkungan itu, atau null bila dipegang orang lain. Hasilnya selalu dibaca
 * ulang: jawaban yang hilang di jalan tidak boleh dianggap gagal ataupun berhasil.
 */
export function takeClaim(client, environment, sha, request) {
  // Nomor acak membuat dua klaim tidak pernah berisi sama, jadi tag-nya membuktikan pemiliknya.
  const note = `${request} ${new Date().toISOString()} ${nonce()}`;
  const tag = client.createClaim(environment, sha, note);
  return tag && client.claimHolder(environment) === tag ? tag : null;
}

/**
 * Sakelar berisi izin sekali pakai selama `work` berjalan, lalu dikembalikan ke `false`. Keamanannya
 * tidak bergantung pada pengembalian itu: izin yang tertinggal ditolak GitHub Actions untuk commit lain,
 * run lain, sesudah kedaluwarsa, atau tanpa klaimnya.
 */
export async function withPermit(client, gate, permit, work, wait = sleep) {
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
    if (!(await closeGate(client, gate, wait)))
      console.log(
        `PERHATIAN: ${gate} belum kembali false. Izinnya hanya untuk run ini dan mati sendiri dalam 10 menit. Ubah ke false di GitHub.`,
      );
    for (const signal of SIGNALS) process.off(signal, interrupted);
  }
}

/**
 * Memulai tepat satu pemasangan, lalu menunggu sampai sakelar tidak dibaca lagi. Mengembalikan tiket
 * yang mengikat commit, permintaan, run, dan percobaannya.
 */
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

  const ticket = { environment, sha, request, id: source?.runId ?? null };
  ticket.attempt = source ? source.attempt + 1 : 1;
  // Jawaban yang gagal belum tentu berarti tidak mulai, jadi run-nya tetap dicari.
  let limit = started ? START_LIMIT : UNSURE_LIMIT;
  for (let waited = 0; waited < limit; waited += POLL) {
    await wait(POLL);
    if (ticket.id === null) {
      // Hanya run dengan nomor permintaan ini. Run terbaru bisa milik orang lain.
      const runs = client.requestRuns(request) ?? [];
      if (runs.length > 1)
        throw new Error(`Ada ${runs.length} run untuk satu permintaan. Periksa.`);
      if (runs.length === 0) continue;
      ticket.id = runs[0];
    }
    const seen = observe(client, ticket);
    if (!seen) continue;
    limit = START_LIMIT;
    const step = seen.job?.steps.find(({ name }) => name === LAST_GATED_STEP);
    if (step?.conclusion === "success" || seen.run.status === "completed") return ticket;
  }
  throw new Error(
    limit === START_LIMIT
      ? `Pemasangan belum berjalan dalam 10 menit. Periksa run ${ticket.id ?? "di tab Actions"}.`
      : "GitHub menolak memulai pemasangan, dan tidak ada run miliknya. Periksa tab Actions.",
  );
}

/** Hasil job pemasangannya. Run yang lulus karena job itu terlewat bukan pemasangan yang berhasil. */
export async function finish(client, ticket, wait = sleep) {
  for (let waited = 0; waited < FINISH_LIMIT; waited += POLL) {
    const seen = observe(client, ticket);
    if (seen?.run.status === "completed") {
      const job = seen.job?.conclusion ?? "tidak terbaca";
      return seen.run.conclusion === "success" || job !== "success" ? job : seen.run.conclusion;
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

/** Memasang satu kali dan melaporkan hasilnya apa adanya. `true` bila berhasil dan klaimnya terlepas. */
async function install(client, environment, sha, { source, wanted, fetchHealth, wait }) {
  const request =
    environment === "production" ? nonce() : attemptRequest(source.runId, source.attempt + 1);
  const claim = takeClaim(client, environment, sha, request);
  if (!claim) {
    console.log(
      "KURANG Rilis lain baru saja mengambil klaim, atau klaimnya tidak terbaca. Tidak ada yang dipasang.",
    );
    return false;
  }
  /** "claimed" belum memasang apa pun, "started" mungkin sudah, "released" klaimnya sudah lepas. */
  let stage = "claimed";
  try {
    // Rilis lain bisa selesai di antara pemeriksaan pertama dan klaim ini.
    const again = readiness(client, environment, sha, wanted, claim).problems;
    const changes = await pendingChanges(client, environment, sha, fetchHealth);
    const problem = installedProblem(changes, sha);
    if (problem) again.push(problem);
    for (const text of again) console.log(`KURANG ${text}`);
    if (again.length > 0) return false;
    const ticket = await withPermit(
      client,
      PLANS[environment].gate,
      createPermit(sha, request),
      () => {
        stage = "started";
        return start(client, environment, sha, { request, source }, wait);
      },
      wait,
    );
    const { id, attempt } = ticket;
    console.log(
      `Berjalan: https://github.com/${client.name}/actions/runs/${id}/attempts/${attempt}`,
    );
    const conclusion = await finish(client, ticket, wait);
    for (const line of evidence(client.log(id, attempt))) console.log(line);
    console.log(`Hasil: ${conclusion}`);
    if (conclusion !== "success") {
      console.log(
        "Jangan Re-run. Bila Versi Worker tertulis di atas, kandidat sudah terpasang tetapi belum tervalidasi.",
      );
      return false;
    }
    const settled = await settleClaim(client, environment, sha, { fetchHealth });
    if (settled.problem) {
      console.log(`Pemasangan berhasil, tetapi klaimnya belum dilepas: ${settled.problem}`);
      return false;
    }
    stage = "released";
    return true;
  } finally {
    // Yang gagal atau tidak diketahui hasilnya tetap memegang klaim, supaya tidak diulang begitu saja.
    if (stage === "started")
      console.log(`Klaim rilis tetap dipegang. ${recoverHelp(environment, sha)}`);
    const kept = stage === "claimed" && dropClaim(client, environment, claim);
    if (kept) console.log(`${kept} ${recoverHelp(environment, sha)}`);
  }
}

async function recover(client, environment, sha, confirmation, options) {
  if (!/^[0-9a-f]{40}$/.test(sha ?? "") || confirmation !== TARGETS[environment].domain) {
    console.log(`KURANG SHA 40 karakter dan alamat persis ${TARGETS[environment].domain}.`);
    return 1;
  }
  const { problem, state } = await settleClaim(client, environment, sha, options);
  if (problem) {
    console.log(`Klaim TIDAK dilepas. ${problem} Lihat DEPLOYMENT_STRATEGY bagian 2.`);
    return 1;
  }
  console.log(
    state === "installed"
      ? "Klaim dilepas. Commit itu terpasang; validasi yang gagal tetap harus diselesaikan."
      : "Klaim dilepas. Pemasangan itu tidak pernah menyentuh database atau aplikasi.",
  );
  return 0;
}

/** `client`, `fetchHealth`, dan `wait` hanya diganti di test. */
export async function main(
  [action, environment, sha, confirmation],
  { client = createClient(), fetchHealth = fetch, wait = sleep } = {},
) {
  if (!["check", "run", "recover"].includes(action) || !Object.hasOwn(PLANS, environment ?? "")) {
    console.log(
      "Pemakaian: pnpm release <check|run|recover> <development|production> <SHA> [alamat]",
    );
    return 1;
  }
  if (action === "recover") return recover(client, environment, sha, confirmation, { fetchHealth });
  client.git("fetch", "--quiet", "origin");
  const wanted = action === "check" ? TARGETS[environment].domain : confirmation;
  const { problems, source } = readiness(client, environment, sha, wanted);
  if (/^[0-9a-f]{40}$/.test(sha ?? "")) {
    const changes = await pendingChanges(client, environment, sha, fetchHealth);
    const { version, migrations } = changes;
    const problem = installedProblem(changes, sha);
    if (problem) problems.push(problem);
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
  const options = { source, wanted, fetchHealth, wait };
  return (await install(client, environment, sha, options)) ? 0 : 1;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.log(`GAGAL ${error.message}`);
    process.exitCode = 1;
  }
}
