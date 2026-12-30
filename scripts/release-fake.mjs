// GitHub dan Git palsu untuk test rilis. Bentuk run, percobaan, dan langkahnya disalin dari run
// sungguhan di repository ini (52644897603, 52635019711, dan 52048426505).
import { readFileSync } from "node:fs";
import { createClient } from "./release-state.mjs";

export const SHA = "a".repeat(40);
const config = readFileSync(new URL("../apps/api/wrangler.jsonc", import.meta.url), "utf8");
const JOB = { "ci.yml": "Deploy ke development", "deploy-production.yml": "Rilis ke production" };

/** Langkah job pemasangan: semua lulus sampai `failed`, sesudahnya terlewat. */
export function steps(environment, failed = "", result = "failure") {
  const names = [
    "Set up job",
    "Run pnpm build",
    "Pastikan izin dan klaim masih aktif",
    `Run pnpm --filter @cic/api exec wrangler --config wrangler.jsonc d1 migrations apply DB --env ${environment} --remote`,
    `Run pnpm --filter @cic/api exec wrangler --config wrangler.jsonc deploy --env ${environment} --var "APP_VERSION:x"`,
    'Run pnpm smoke:web "$APP_URL"',
  ];
  const stop = failed ? names.findIndex((name) => name.includes(failed)) : names.length;
  if (stop < 0) throw new Error(`Langkah tidak dikenal: ${failed}`);
  return names.map((name, index) => ({
    name,
    conclusion: index < stop ? "success" : index === stop ? result : "skipped",
  }));
}
export const attemptOf = (conclusion, jobSteps, status = "completed") => ({
  status,
  conclusion,
  job: { status, conclusion, steps: jobSteps },
});
export const SKIPPED = { ...attemptOf("skipped", []), conclusion: "success" };
export const ciRun = (...attempts) => ({
  ...{ id: 10, file: "ci.yml", title: "Merge", sha: SHA, branch: "development", event: "push" },
  attempts,
});
export const releaseRun = (id, request, ...attempts) => ({
  ...{ id, file: "deploy-production.yml", title: `Rilis production ${SHA} [${request}]` },
  ...{ sha: SHA, branch: "main", event: "workflow_dispatch", attempts },
});

/**
 * `calls` mencatat hanya perintah yang mengubah sesuatu. Beberapa klien bisa memakai satu `state`,
 * seperti dua komputer di satu repository.
 */
export function fake(change = {}) {
  const state = {
    gates: { DEPLOY_STAGING: "false", DEPLOY_PRODUCTION: "false" },
    heads: { main: SHA, development: SHA },
    mainCi: "success",
    /** Terbaru dulu. */
    runs: [ciRun(SKIPPED), releaseRun(20, "lama", attemptOf("success", steps("production")))],
    environment: "branch:main",
    workflow: "- name: Pastikan izin dan klaim masih aktif",
    version: "1234567",
    refs: {},
    /** Objek Git yang dibuat lewat API: commit atau tag beranotasi. */
    objects: {},
    refuse: () => false,
    onStart: () => {},
    ...change,
  };
  const calls = [];
  const write = (label, action) => {
    calls.push(label);
    if (state.refuse(label)) return null;
    // null berarti GitHub menolak, seperti perintah gh yang gagal.
    const answer = action();
    return answer === undefined ? "" : answer;
  };
  const field = (args, name) =>
    args.find((arg) => arg.startsWith(`${name}=`))?.slice(name.length + 1);
  const view = (run, number = run.attempts.length) => {
    const attempt = run.attempts[number - 1];
    if (!attempt) return null;
    const { id, title, sha, branch, event, file } = run;
    return {
      ...{ id, title, event, run_attempt: number, head_sha: sha, head_branch: branch },
      ...{ path: `.github/workflows/${file}`, status: attempt.status },
      conclusion: attempt.conclusion,
    };
  };
  const readRun = (id, number, wantsJobs, filter) => {
    const run = state.runs.find((item) => item.id === Number(id));
    if (!run) return null;
    if (!number) return String(run.attempts.length);
    const seen = view(run, Number(number));
    if (!seen || !wantsJobs) return seen && JSON.stringify(seen);
    const { job } = run.attempts[number - 1];
    if (!job || !filter.includes(JOB[run.file])) return "[]";
    const own = { id: Number(id) * 100 + Number(number), run_attempt: Number(number) };
    return JSON.stringify([{ ...own, head_sha: run.sha, ...job }]);
  };
  /** Seperti GitHub: 100 run per halaman, dan halaman berikutnya hanya dengan --paginate. */
  const releaseRuns = (paginate) => {
    const runs = state.runs.filter(({ file }) => file === "deploy-production.yml");
    if (state.unreadable === "runs") return null;
    const seen = paginate ? runs.slice(0, state.visibleRuns) : runs.slice(0, 100);
    return [runs.length, ...seen.map(({ id, title }) => [id, title])]
      .map((row) => JSON.stringify(row))
      .join("\n");
  };
  const read = (path, filter, paginate) => {
    if (path.includes("matching-refs"))
      return state.refs[path.replace("git/matching-refs/", "refs/")] ?? "none";
    if (path.startsWith("git/commits/")) {
      if (filter === ".tree.sha") return "pohon";
      const object = state.objects[path.split("/").at(-1)];
      return object?.type === "commit" ? `${object.parent} ${object.message}` : null;
    }
    if (path.includes("deployment-branch-policies")) return state.environment;
    if (path.startsWith("branches/")) return state.heads[path.split("/").at(-1)];
    const one = path.match(/^actions\/runs\/(\d+)(?:\/attempts\/(\d+)(\/jobs)?)?/);
    if (one) return readRun(one[1], one[2], one[3], filter);
    const file = path.match(/workflows\/([\w.-]+)\/runs/)?.[1];
    if (!file) throw new Error(`Tidak dikenal: ${path}`);
    if (filter.startsWith(".total_count")) return releaseRuns(paginate);
    const runs = state.runs.filter((run) => run.file === file);
    if (path.includes("branch=main&event=push")) return state.mainCi;
    const status = path.match(/&status=(\w+)/)?.[1];
    if (status) {
      if (state.unreadable === status) return null;
      const found = runs.filter((run) => view(run).status === status);
      return found.map(({ id }) => `${id}\n`).join("");
    }
    return JSON.stringify(view(runs[0]));
  };
  const git = (args) => {
    if (args[0] === "show") return args[1].includes(".github/") ? state.workflow : config;
    if (args[0] === "ls-tree") return "apps/api/wrangler.jsonc\napps/api/src";
    if (args[0] === "diff") return state.diff === undefined ? "" : state.diff;
    return "";
  };
  const run = (command, args) => {
    if (command === "git") return git(args);
    const text = args.join(" ");
    if (text.startsWith("repo view"))
      return text.includes("--json id") ? "R_1\n" : "pemilik/repo\n";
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
    if (text.startsWith("run view"))
      return state.log?.[args[args.indexOf("--attempt") + 1]] ?? "log percobaan lain";
    if (args[1] === "graphql")
      // Seperti updateRefs: syarat beforeOid diperiksa saat menghapus, bukan sebelumnya.
      return write("lepas", () => {
        const ref = field(args, "ref");
        const before = field(args, "tag");
        if (!field(args, "query").includes("beforeOid: $tag")) throw new Error("Tanpa syarat");
        // Jawaban aslinya: "Invalid object type tag, expected commit" (31 Desember 2026).
        if (state.objects[before]?.type !== "commit") return null;
        if (state.refs[ref] !== before) return null;
        delete state.refs[ref];
      });
    if (args[1] !== "-X")
      return read(args[1].replace("repos/pemilik/repo/", ""), args[3], args.includes("--paginate"));
    const path = args[3].replace("repos/pemilik/repo/git/", "");
    if (path === "tags" || path === "commits") {
      const id = `objek${Object.keys(state.objects).length + 1}`;
      const parent = field(args, path === "tags" ? "object" : "parents[]");
      const type = path === "tags" ? "tag" : "commit";
      state.objects[id] = { type, parent, message: field(args, "message") };
      return `${id}\n`;
    }
    if (args[2] === "POST")
      // Seperti GitHub: ref yang sudah ada ditolak, dan yang berhasil hanya satu.
      return write("klaim", () => {
        const ref = field(args, "ref");
        if (state.refs[ref]) return null;
        state.refs[ref] = field(args, "sha");
        return ref;
      });
    throw new Error(`Tidak dikenal: ${text}`);
  };
  const fetchHealth = (environment) => async () => {
    const version = typeof state.version === "function" ? state.version() : state.version;
    if (version === null) throw new Error("putus");
    return Response.json({ data: { environment, version } });
  };
  return { client: createClient(run), run, state, calls, fetchHealth };
}

/** Klaim yang sudah dipegang, diambil `minutes` menit yang lalu. */
export function hold(state, environment, request, { sha = SHA, minutes = 5 } = {}) {
  const time = new Date(Date.now() - minutes * 60_000).toISOString();
  state.objects.klaim = { type: "commit", parent: sha, message: `${request} ${time}` };
  state.refs[`refs/tags/deploy-claim/${environment}`] = "klaim";
}
