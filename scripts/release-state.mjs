// Keadaan satu pemasangan menurut GitHub: run, percobaan, dan job yang diizinkan, lalu apakah klaimnya
// boleh dilepas. Yang tidak terbaca atau tidak cocok selalu berarti klaim tetap dipegang.
import { setTimeout as sleep } from "node:timers/promises";
import { RELEASE_RUNS, runsOf } from "./check-release.mjs";
import { TARGETS } from "./deploy-config.mjs";
import {
  CLOCK_SLACK,
  claimHolder,
  claimRef,
  LIFETIME,
  readClaim,
  runCommand,
} from "./deploy-permit.mjs";

export const PLANS = {
  development: {
    gate: "DEPLOY_STAGING",
    workflow: "ci.yml",
    branch: "development",
    event: "push",
    job: "Deploy ke development",
  },
  production: {
    gate: "DEPLOY_PRODUCTION",
    workflow: "deploy-production.yml",
    branch: "main",
    event: "workflow_dispatch",
    job: "Rilis ke production",
  },
};
/** Permintaan yang tidak punya run baru dianggap tidak pernah mulai sesudah izinnya pasti mati. */
const NEVER_STARTED = 2 * (LIFETIME + CLOCK_SLACK) * 1000;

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
    /** Termasuk run lama yang sedang diulang: urutannya menurut waktu dibuat, bukan waktu diulang. */
    activeRuns: ({ workflow, branch, event }) =>
      json(
        `actions/workflows/${workflow}/runs?per_page=100&branch=${branch}&event=${event}`,
        '[.workflow_runs[] | select(.status != "completed") | .id]',
      ),
    /** Nomor percobaan terbaru run itu. */
    latestAttempt: (id) => json(`actions/runs/${id}`, ".run_attempt"),
    attempt: (id, attempt) =>
      json(
        `actions/runs/${id}/attempts/${attempt}`,
        "{id, run_attempt, status, conclusion, head_sha, head_branch, event, path, title: .display_title}",
      ),
    /** Job dari satu percobaan saja, atau null bila tidak ada atau lebih dari satu. */
    job: (id, attempt, title) => {
      const jobs = json(
        `actions/runs/${id}/attempts/${attempt}/jobs?per_page=100`,
        `[.jobs[] | select(.name == "${title}") | {id, run_attempt, head_sha, status, conclusion, steps: [.steps[] | {name, conclusion}]}]`,
      );
      return jobs?.length === 1 ? jobs[0] : null;
    },
    dispatch: (workflow, ...fields) =>
      gh("workflow", "run", workflow, "-R", name, "--ref", "main", ...fields) !== null,
    rerunJob: (id) => gh("run", "rerun", "-R", name, "--job", String(id)) !== null,
    log: (id, attempt) =>
      run(
        "gh",
        ["run", "view", String(id), "-R", name, "--attempt", String(attempt), "--log"],
        180_000,
      ) ?? "",
    /** ID semua run milik permintaan itu, atau null bila tidak terbaca. */
    requestRuns: (request) => json(RELEASE_RUNS, `[${runsOf(request)}]`),
    claimHolder: (environment) => claimHolder(api, environment),
    readClaim: (environment) => readClaim(api, environment),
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

/** Versi yang sedang melayani lingkungan itu, atau null bila tidak bisa dipastikan. */
export async function installedVersion(environment, request = fetch) {
  const url = `https://${TARGETS[environment].domain}/api/v1/health`;
  const data = await request(url, { signal: AbortSignal.timeout(10_000) })
    .then((response) => response.json())
    .then((body) => body.data)
    .catch(() => null);
  return data?.environment === environment && /^[0-9a-f]{7}$/.test(data.version ?? "")
    ? data.version
    : null;
}

/**
 * Percobaan yang diizinkan beserta job pemasangannya, atau null bila belum ada atau tidak terbaca.
 * Percobaan lain tidak pernah dipakai: rerun satu job menyalin hasil job lain ke percobaan barunya,
 * jadi "success" di sana belum tentu pemasangan yang baru.
 */
export function observe(client, { environment, sha, request, id, attempt }) {
  const { workflow, branch, event, job: title } = PLANS[environment];
  const latest = client.latestAttempt(id);
  if (latest === null || latest < attempt) return null;
  if (latest > attempt)
    throw new Error(`Run ${id} sudah diulang (percobaan ${latest}, yang diizinkan ${attempt}).`);
  const run = client.attempt(id, attempt);
  if (!run) return null;
  // Production selalu berjalan dari main, jadi commit yang dirilis ada di judulnya, bukan di head_sha.
  const isSameCommit =
    environment === "production"
      ? run.title === `Rilis production ${sha} [${request}]`
      : run.head_sha === sha;
  const isExpected =
    run.id === id &&
    run.run_attempt === attempt &&
    run.path === `.github/workflows/${workflow}` &&
    run.head_branch === branch &&
    run.event === event;
  if (!isSameCommit || !isExpected)
    throw new Error(`Run ${id} percobaan ${attempt} bukan pemasangan commit dan permintaan ini.`);
  const job = client.job(id, attempt, title);
  if (job && (job.run_attempt !== attempt || job.head_sha !== run.head_sha))
    throw new Error(`Job di run ${id} bukan dari percobaan ${attempt}.`);
  return { run, job };
}

/**
 * Yang dilakukan job itu terhadap lingkungannya: "untouched", "installed", atau "uncertain". Langkah
 * yang tidak ditemukan bukan bukti bahwa langkah itu tidak berjalan.
 */
export function deploymentState(job) {
  if (job?.status !== "completed") return "uncertain";
  if (job.conclusion === "skipped" && job.steps.length === 0) return "untouched";
  const result = (part) => job.steps.find(({ name }) => name.includes(part))?.conclusion;
  const migration = result(" d1 migrations apply DB --env ");
  const worker = result(" wrangler.jsonc deploy --env ");
  if (migration === "skipped" && worker === "skipped") return "untouched";
  return migration === "success" && worker === "success" ? "installed" : "uncertain";
}

/** Run dan percobaan milik klaim itu; `problem` bila belum bisa dipastikan. */
function claimedRun(client, environment, { request, takenAt }, now) {
  const never =
    now - takenAt > NEVER_STARTED
      ? { state: "untouched" }
      : { problem: "Run-nya belum terlihat. Coba lagi 30 menit sesudah klaim diambil." };
  if (environment === "production") {
    const runs = client.requestRuns(request);
    if (!runs) return { problem: "Daftar run tidak terbaca." };
    if (runs.length > 1) return { problem: `Ada ${runs.length} run untuk satu permintaan.` };
    return runs.length === 0 ? never : { id: runs[0], attempt: 1 };
  }
  const [, id, attempt] = /^(\d+)-(\d+)$/.exec(request) ?? [];
  if (!id) return { problem: "Nomor permintaan di klaim tidak dikenal." };
  const latest = client.latestAttempt(id);
  if (latest === null) return { problem: `Run ${id} tidak terbaca.` };
  return latest < Number(attempt) ? never : { id: Number(id), attempt: Number(attempt) };
}

/** Klaim, run, percobaan, commit, dan versi terpasang harus menceritakan hal yang sama. */
export async function claimVerdict(client, environment, sha, fetchHealth, now = Date.now()) {
  const claim = client.readClaim(environment);
  if (!claim) return { problem: "Klaim rilis tidak terbaca." };
  if (claim.tag === "none") return { problem: "Tidak ada klaim rilis yang aktif." };
  if (claim.sha !== sha) return { problem: `Klaim itu untuk commit ${claim.sha}.` };

  const found = claimedRun(client, environment, claim, now);
  if (found.problem) return found;
  let state = found.state;
  if (!state) {
    const { id, attempt } = found;
    const label = `Run ${id} percobaan ${attempt}`;
    let seen;
    try {
      seen = observe(client, { environment, sha, request: claim.request, id, attempt });
    } catch (error) {
      return { problem: error.message };
    }
    if (!seen) return { problem: `${label} tidak terbaca.` };
    if (seen.run.status !== "completed") return { problem: `${label} masih berjalan.` };
    state = deploymentState(seen.job);
    if (state === "uncertain")
      return { problem: `${label} berhenti di tengah pemasangan, jadi hasilnya tidak pasti.` };
  }

  const version = await installedVersion(environment, fetchHealth);
  if (!version) return { problem: "Versi terpasang tidak terbaca." };
  if (sha.startsWith(version) !== (state === "installed"))
    return { problem: `Versi terpasang ${version} tidak cocok dengan hasil run-nya.` };
  return { claim, state };
}

/** Mengembalikan sakelar ke `false`, dan baru percaya sesudah dibaca ulang. */
export async function closeGate(client, gate, wait = sleep) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    client.setGate(gate, "false");
    if (client.gate(gate) === "false") return true;
    await wait(2_000);
  }
  return false;
}

/** Hanya klaim sendiri yang dilepas, dan hanya sesudah izinnya terbukti tertutup. */
export async function dropClaim(client, environment, tag, wait = sleep) {
  // Diperiksa sebelum sakelar disentuh: isinya bisa izin milik pemegang klaim yang lain.
  if (client.claimHolder(environment) !== tag) return false;
  if (!(await closeGate(client, PLANS[environment].gate, wait))) return false;
  client.deleteClaim(environment);
  return client.claimHolder(environment) === "none";
}

/**
 * Satu-satunya cara melepas klaim yang pemasangannya mungkin sudah mulai. Diperiksa lagi sesudah
 * izinnya ditutup, karena run bisa mulai di antara pemeriksaan pertama dan penutupan itu.
 */
export async function settleClaim(client, environment, sha, { fetchHealth, wait = sleep } = {}) {
  const before = await claimVerdict(client, environment, sha, fetchHealth);
  if (before.problem) return before;
  if (!(await closeGate(client, PLANS[environment].gate, wait)))
    return { problem: `${PLANS[environment].gate} belum kembali false.` };
  const after = await claimVerdict(client, environment, sha, fetchHealth);
  if (after.problem) return after;
  if (after.claim.tag !== before.claim.tag) return { problem: "Klaimnya berganti pemegang." };
  if (!(await dropClaim(client, environment, after.claim.tag, wait)))
    return { problem: "Klaim rilis belum terlepas." };
  return { state: after.state };
}
