// Keadaan satu pemasangan menurut GitHub: run, percobaan, dan job yang diizinkan, lalu apakah klaimnya
// boleh dilepas. Yang tidak terbaca atau tidak cocok selalu berarti klaim tetap dipegang.
import { setTimeout as sleep } from "node:timers/promises";
import { requestRuns } from "./check-release.mjs";
import {
  CLAIM_LIFETIME,
  claimHolder,
  claimRef,
  installedVersion,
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
/** Semua status sebelum selesai, urut maju: run yang berpindah status tetap tertangkap sesudahnya. */
const ACTIVE = ["requested", "pending", "waiting", "queued", "in_progress"];
/** Permintaan tanpa run baru dianggap tidak pernah mulai sesudah klaimnya pasti tidak berlaku lagi. */
const NEVER_STARTED = 2 * CLAIM_LIFETIME * 1000;
/**
 * Menghapus ref hanya bila isinya masih `tag`. GitHub memeriksa dan menghapus dalam satu operasi, jadi
 * klaim rilis lain tidak bisa ikut terhapus. DELETE di REST tidak punya syarat itu. GitHub hanya
 * menerima commit di sini, karena itu klaimnya commit.
 */
const RELEASE_CLAIM = `mutation($repo: ID!, $ref: GitRefname!, $tag: GitObjectID!) {
  updateRefs(input: {repositoryId: $repo, refUpdates: [
    {name: $ref, beforeOid: $tag, afterOid: "${"0".repeat(40)}"}
  ]}) { clientMutationId }
}`;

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
    /**
     * ID semua run yang belum selesai, atau null bila ada yang tidak terbaca. Dicari per status, karena
     * run lama yang sedang diulang tetap berada di urutan lamanya dan bisa di luar 100 run terbaru.
     */
    activeRuns: ({ workflow, branch, event }) => {
      const pages = ACTIVE.map((status) =>
        gh(
          "api",
          `repos/${name}/actions/workflows/${workflow}/runs?per_page=100&branch=${branch}&event=${event}&status=${status}`,
          ...["--jq", ".workflow_runs[].id", "--paginate"],
        ),
      );
      return pages.includes(null)
        ? null
        : pages.flatMap((page) => page.split("\n").filter(Boolean));
    },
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
    requestRuns: (request) => requestRuns(run, name, request),
    claimHolder: (environment) => claimHolder(api, environment),
    readClaim: (environment) => readClaim(api, environment),
    createClaim: (environment, sha, note) => {
      const tree = api(`git/commits/${sha}`, ".tree.sha");
      const fields = { message: note, tree, "parents[]": sha };
      const tag = tree && post("git/commits", ".sha", fields);
      if (tag) post("git/refs", ".ref", { ref: `refs/${claimRef(environment)}`, sha: tag });
      return tag;
    },
    /** Melepas klaim itu saja. Klaim lain yang sudah menggantikannya tidak tersentuh. */
    releaseClaim: (environment, tag) => {
      const id = gh("repo", "view", name, "--json", "id", "--jq", ".id");
      const fields = { query: RELEASE_CLAIM, repo: id, ref: `refs/${claimRef(environment)}`, tag };
      const args = Object.entries(fields).flatMap(([key, value]) => ["-f", `${key}=${value}`]);
      return id ? gh("api", "graphql", ...args) : null;
    },
    git: (...args) => run("git", args)?.trim() ?? null,
  };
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
    if (!runs) return { problem: "Daftar run tidak terbaca lengkap." };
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

/**
 * Melepas klaim `tag`, atau alasan belum terlepas. Sakelar hanya dibaca: GitHub tidak bisa menulisnya
 * dengan syarat pemegang klaim, jadi menulis dari sini bisa menimpa izin rilis berikutnya.
 */
export function dropClaim(client, environment, tag) {
  const { gate } = PLANS[environment];
  if (client.gate(gate) !== "false")
    return `${gate} belum false. Pastikan tidak ada rilis lain, ubah ke false di GitHub, lalu ulangi.`;
  client.releaseClaim(environment, tag);
  // Jawaban yang hilang di jalan tidak dianggap gagal ataupun berhasil, jadi pemegangnya dibaca ulang.
  const holder = client.claimHolder(environment);
  return holder === null || holder === tag ? "Klaim rilis belum terlepas." : null;
}

/**
 * Satu-satunya cara melepas klaim yang pemasangannya mungkin sudah mulai. Putusannya tidak bisa basi:
 * run yang sudah selesai tidak boleh diulang, dan klaim setua NEVER_STARTED ditolak workflow.
 */
export async function settleClaim(client, environment, sha, { fetchHealth } = {}) {
  const { problem, claim, state } = await claimVerdict(client, environment, sha, fetchHealth);
  if (problem) return { problem };
  const kept = dropClaim(client, environment, claim.tag);
  return kept ? { problem: kept } : { state };
}
