// Menolak rilis production yang tidak memenuhi syarat, sebelum kredensial apa pun dibuka.
// Dipanggil .github/workflows/deploy-production.yml. Hanya membaca Git dan GitHub.
import { pathToFileURL } from "node:url";
import { parseConfig, targetProblems } from "./deploy-config.mjs";
import { claimProblem, permitProblem, readClaim, runCommand } from "./deploy-permit.mjs";

export const CONFIRMATION = "coreisecconsulting.my.id";

/** Berlaku sama untuk rilis lewat perintah dan rilis darurat dengan tangan. Tidak ada jalur lain. */
function authorizationProblems({ gate, sha, request, attempt, isFirstRun, claim }) {
  const problems = [permitProblem(gate, sha, request), claimProblem(claim, sha, request)];
  if (attempt !== "1" || !isFirstRun)
    problems.push("Izin sekali pakai itu sudah dipakai run lain.");
  return problems.filter(Boolean);
}

/** Semua syarat dikumpulkan, supaya pemilik proyek melihat seluruh kekurangannya sekaligus. */
export const releaseProblems = (release) => [
  ...authorizationProblems(release),
  ...conditionProblems(release),
];

/** Syarat selain izin dan klaim, supaya bisa diperiksa sebelum keduanya dibuat. */
export function conditionProblems(release) {
  const problems = [];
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

/**
 * ID semua run production yang judulnya memuat nomor permintaan itu, atau null bila daftarnya tidak
 * terbukti lengkap. Tanpa saringan `event`, karena GitHub memotong hasil yang disaring di 1.000 run.
 */
export function requestRuns(run, repository, request) {
  const path = `repos/${repository}/actions/workflows/deploy-production.yml/runs?per_page=100`;
  const filter = ".total_count, (.workflow_runs[] | [.id, .display_title] | @json)";
  const text = run("gh", ["api", path, "--jq", filter, "--paginate"]);
  const rows = (text ?? "")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const totals = rows.filter(Number.isInteger);
  const titles = new Map(rows.filter(Array.isArray));
  if (totals.length === 0 || titles.size < Math.max(...totals)) return null;
  return [...titles].filter(([, title]) => title.endsWith(`[${request}]`)).map(([id]) => id);
}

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
      String(Math.min(...(requestRuns(run, GITHUB_REPOSITORY, request) ?? []))) === GITHUB_RUN_ID,
    claim: readClaim(api, "production"),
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
