// Izin pasang sekali pakai dan klaim eksklusif. Keduanya wajib untuk setiap pemasangan, dimulai lewat
// `pnpm release run` ataupun dengan tangan, dan diperiksa GitHub Actions, bukan komputer penulisnya.
//
//   Izin, di sakelar deploy:         permit:<SHA>:<permintaan>:<kedaluwarsa, detik epoch>
//   Klaim, tag deploy-claim/<env>:   tag beranotasi ke <SHA>, pesannya "<permintaan> <waktu ISO>"
//
// Bila komputer penulisnya mati, izin yang tertinggal tidak berlaku untuk commit lain, run lain,
// sesudah waktunya, atau tanpa klaimnya.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const LIFETIME = 10 * 60;
/** Selisih jam yang wajar antara komputer penulis dan runner. */
export const CLOCK_SLACK = 5 * 60;
const PERMIT = /^permit:([0-9a-f]{40}):([0-9a-f-]{3,64}):(\d{10})$/;

const seconds = () => Math.floor(Date.now() / 1000);
export const createPermit = (sha, request, now = seconds()) =>
  `permit:${sha}:${request}:${now + LIFETIME}`;

/** Alasan izin ditolak, atau null bila berlaku. */
export function permitProblem(gate, sha, request, now = seconds()) {
  const [, forSha, forRequest, expires] = PERMIT.exec(gate ?? "") ?? [];
  if (!forSha) return "Sakelar bukan izin sekali pakai yang sah.";
  if (forSha !== sha) return "Izin sekali pakai itu untuk commit lain.";
  if (forRequest !== request) return "Izin sekali pakai itu untuk run lain.";
  const left = Number(expires) - now;
  if (left <= 0) return "Izin sekali pakai sudah kedaluwarsa.";
  return left > LIFETIME + CLOCK_SLACK ? "Izin sekali pakai berlaku terlalu lama." : null;
}

/** Development mengulang job di run yang sudah ada, jadi izinnya untuk satu percobaan run itu. */
export const attemptRequest = (runId, attempt) => `${runId}-${attempt}`;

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

/** Membuat ref adalah satu operasi di GitHub: dari beberapa pemanggil hanya satu yang berhasil. */
export const claimRef = (environment) => `tags/deploy-claim/${environment}`;

/** Pemegang klaim, "none" bila bebas, atau null bila tidak terbaca. `api` membaca GitHub. */
export const claimHolder = (api, environment) =>
  api(
    `git/matching-refs/${claimRef(environment)}`,
    `[.[] | select(.ref == "refs/${claimRef(environment)}") | .object.sha] | first // "none"`,
  );

/** Isi klaim yang sedang aktif: { tag, sha, request, takenAt }, { tag: "none" }, atau null. */
export function readClaim(api, environment) {
  const tag = claimHolder(api, environment);
  if (!tag || tag === "none") return tag ? { tag } : null;
  const text = api(`git/tags/${tag}`, '.object.type + " " + .object.sha + " " + .message');
  const [, sha, request, time] =
    /^commit ([0-9a-f]{40}) ([0-9a-f-]{3,64}) (\d{4}-\S+Z)$/.exec(text?.trim() ?? "") ?? [];
  const takenAt = Date.parse(time ?? "");
  return Number.isNaN(takenAt) ? null : { tag, sha, request, takenAt };
}

/** Alasan klaim yang aktif bukan milik pemasangan ini, atau null bila cocok. */
export function claimProblem(claim, sha, request) {
  if (!claim) return "Klaim rilis tidak terbaca.";
  if (claim.tag === "none") return "Tidak ada klaim rilis yang aktif.";
  if (claim.sha !== sha) return "Klaim rilis yang aktif untuk commit lain.";
  return claim.request === request ? null : "Klaim rilis yang aktif untuk permintaan lain.";
}

/** Dipakai di awal job development, dan sekali lagi tepat sebelum database disentuh di keduanya. */
function authorizationProblem(environment, env) {
  const { GATE, GITHUB_REPOSITORY, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = env;
  const isProduction = environment === "production";
  if (!isProduction && environment !== "development") return "Lingkungan tidak dikenal.";
  if (isProduction && GITHUB_RUN_ATTEMPT !== "1") return "Run rilis tidak boleh diulang.";
  const sha = isProduction ? env.COMMIT : env.GITHUB_SHA;
  const request = isProduction ? env.REQUEST : attemptRequest(GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT);
  const api = (path, filter) =>
    runCommand("gh", ["api", `repos/${GITHUB_REPOSITORY}/${path}`, "--jq", filter])?.trim();
  return (
    permitProblem(GATE, sha, request) ?? claimProblem(readClaim(api, environment), sha, request)
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const problem = authorizationProblem(process.argv[2], process.env);
  console.log(problem ? `::error::${problem}` : "Izin dan klaim berlaku untuk run ini.");
  process.exit(problem ? 1 : 0);
}
