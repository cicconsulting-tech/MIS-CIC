// Menolak rilis production yang tidak memenuhi syarat, sebelum kredensial apa pun dibuka.
// Dipanggil .github/workflows/deploy-production.yml. Hanya membaca Git dan GitHub.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";
import { parseConfig, targetProblems } from "./deploy-config.mjs";
import { permitProblem } from "./deploy-permit.mjs";

export const CONFIRMATION = "coreisecconsulting.my.id";

/** Rilis manual memakai sakelar `true`. Rilis otomatis hanya diterima dengan izin sekali pakainya. */
function gateProblems({ gate, sha, request, attempt, isFirstRun }) {
  if (!request) return gate === "true" ? [] : ["DEPLOY_PRODUCTION tidak bernilai true."];
  const problem = permitProblem(gate, sha, request);
  if (problem) return [problem];
  return attempt === "1" && isFirstRun ? [] : ["Izin sekali pakai itu sudah dipakai run lain."];
}

/** Semua syarat dikumpulkan, supaya pemilik proyek melihat seluruh kekurangannya sekaligus. */
export function releaseProblems(release) {
  const problems = gateProblems(release);
  if (release.ref !== "refs/heads/main") problems.push("Rilis hanya dijalankan dari branch main.");
  if (release.confirmation !== CONFIRMATION)
    problems.push(`Konfirmasi harus persis ${CONFIRMATION}.`);
  // Required reviewers sengaja tidak diminta: pengembangnya satu orang (keputusan pemilik proyek
  // 25 Desember 2026). Yang tetap wajib: Environment-nya ada, karena GitHub membuat yang tidak ada
  // tanpa perlindungan apa pun, dan hanya main yang boleh memakai kredensialnya.
  if (!release.isLimitedToMain)
    problems.push("Environment production belum ada, atau belum dibatasi hanya untuk branch main.");
  if (!/^[0-9a-f]{40}$/.test(release.sha)) {
    problems.push("Commit harus ditulis lengkap, 40 karakter.");
    return problems;
  }
  if (!release.isOnMain) problems.push("Commit itu tidak ada di main.");
  if (!release.hasPassedCi) problems.push("CI commit itu di main belum lulus.");
  if (!release.config) problems.push("apps/api/wrangler.jsonc di commit itu tidak terbaca.");
  else problems.push(...targetProblems(release.config, "production", release.files));
  return problems;
}

/** Tanpa batas waktu, jaringan yang menggantung ikut menahan pemulihan sakelar. */
export const runCommand = (command, args, timeout = 60_000) => {
  try {
    return execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      maxBuffer: 64 * 1024 * 1024,
      timeout,
    });
  } catch {
    // Yang tidak bisa dibaca dianggap belum terpenuhi.
    return null;
  }
};

export const RELEASE_RUNS =
  "actions/workflows/deploy-production.yml/runs?event=workflow_dispatch&per_page=50";
/** Filter jq: ID run yang judulnya memuat nomor permintaan itu. */
export const runsOf = (request) =>
  `.workflow_runs[] | select(.display_title | endswith("[${request}]")) | .id`;

/** `run` menjalankan perintah dan mengembalikan keluarannya, atau null bila gagal. */
export function readRelease(
  {
    COMMIT = "",
    CONFIRMATION: typed = "",
    REQUEST = "",
    GITHUB_REF,
    GITHUB_REPOSITORY,
    GITHUB_RUN_ID,
    GITHUB_RUN_ATTEMPT,
    GATE,
  },
  run = runCommand,
) {
  const sha = COMMIT.trim();
  const request = REQUEST.trim();
  const known = /^[0-9a-f]{40}$/.test(sha);
  const api = (path, filter) =>
    run("gh", ["api", `repos/${GITHUB_REPOSITORY}/${path}`, "--jq", filter])?.trim();
  const text = known ? run("git", ["show", `${sha}:apps/api/wrangler.jsonc`]) : null;
  return {
    sha,
    ref: GITHUB_REF,
    gate: GATE,
    request,
    attempt: GITHUB_RUN_ATTEMPT,
    // Permintaan yang sama terkirim dua kali: hanya run pertama yang boleh memasang.
    isFirstRun:
      /^[0-9a-f]{32}$/.test(request) &&
      api(RELEASE_RUNS, `[${runsOf(request)}] | min`) === GITHUB_RUN_ID,
    confirmation: typed.trim(),
    isOnMain: known && run("git", ["merge-base", "--is-ancestor", sha, "origin/main"]) !== null,
    hasPassedCi:
      known &&
      api(
        `actions/workflows/ci.yml/runs?head_sha=${sha}&branch=main&event=push&per_page=1`,
        ".workflow_runs[0].conclusion",
      ) === "success",
    isLimitedToMain:
      api(
        "environments/production/deployment-branch-policies",
        '[.branch_policies[] | .type + ":" + .name] | join(",")',
      ) === "branch:main",
    config: text ? parseConfig(text) : null,
    files: known
      ? (run("git", ["ls-tree", "--name-only", sha, "apps/api/"]) ?? "").split("\n")
      : [],
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const problems = releaseProblems(readRelease(process.env));
  for (const problem of problems) console.log(`::error::${problem}`);
  if (problems.length === 0) console.log("Semua syarat rilis terpenuhi.");
  process.exit(problems.length > 0 ? 1 : 0);
}
