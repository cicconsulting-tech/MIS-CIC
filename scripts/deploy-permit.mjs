// Izin pasang sekali pakai, ditulis `pnpm release run` ke sakelar deploy sebagai pengganti `true`.
//
//   permit:<SHA>:<permintaan>:<kedaluwarsa, detik epoch>
//
// Diperiksa GitHub Actions, bukan komputer yang menulisnya. Bila komputer itu mati atau putus dari
// jaringan, izin yang tertinggal tidak berlaku untuk commit lain, run lain, atau sesudah waktunya.
import { pathToFileURL } from "node:url";

const LIFETIME = 10 * 60;
/** Selisih jam yang wajar antara komputer penulis dan runner. */
const CLOCK_SLACK = 5 * 60;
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

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { GATE, GITHUB_SHA, GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT } = process.env;
  const problem =
    GATE === "true"
      ? null
      : permitProblem(GATE, GITHUB_SHA, attemptRequest(GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT));
  console.log(problem ? `::error::${problem}` : "Sakelar development berlaku untuk run ini.");
  process.exit(problem ? 1 : 0);
}
