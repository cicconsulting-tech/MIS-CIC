import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const assetPaths = (html) =>
  [
    ...new Set([...html.matchAll(/"(\/build\/[\w.-]+\.(?:js|css))"/g)].map((match) => match[1])),
  ].sort();

export async function waitForDeployment({
  base,
  environment,
  version,
  pages,
  request = fetch,
  timeoutMs = 120_000,
  intervalMs = 3_000,
  report = console.log,
}) {
  const deadline = AbortSignal.timeout(timeoutMs);
  const get = (path) =>
    request(new URL(path, base), {
      redirect: "manual",
      signal: AbortSignal.any([deadline, AbortSignal.timeout(10_000)]),
    });

  async function check() {
    const health = await get("/api/v1/health");
    const { data } = (await health.json().catch(() => null)) ?? {};
    if (
      health.status !== 200 ||
      data?.environment !== environment ||
      data?.version !== version ||
      data?.status !== "ok" ||
      data?.checks?.database !== "ok"
    ) {
      throw new Error(
        `health: status ${health.status}, membutuhkan ${environment} ${version} yang sehat`,
      );
    }

    const files = new Set();
    for (const [path, expected] of pages) {
      const page = await get(path);
      const mime = page.headers.get("content-type") ?? "";
      const actual = assetPaths(await page.text());
      if (page.status !== 200 || !mime.startsWith("text/html")) {
        throw new Error(`${path}: status ${page.status}, jenis ${mime}`);
      }
      if (actual.join("\n") !== expected.join("\n")) {
        throw new Error(`${path}: referensi aset berbeda dari build kandidat`);
      }
      for (const file of actual) files.add(file);
    }

    const failures = await Promise.all(
      [...files].map(async (file) => {
        try {
          const response = await get(file);
          const mime = response.headers.get("content-type") ?? "";
          await response.body?.cancel();
          const expected = file.endsWith(".js")
            ? /^(?:text|application)\/javascript\b/
            : /^text\/css\b/;
          return response.status === 200 && expected.test(mime)
            ? null
            : `${file}: status ${response.status}, jenis ${mime}`;
        } catch (error) {
          return `${file}: ${error.message}`;
        }
      }),
    );
    const problems = failures.filter(Boolean);
    if (problems.length) throw new Error(problems.join("; "));
  }

  let consecutive = 0;
  let lastProblem = "pemeriksaan belum selesai";
  while (!deadline.aborted) {
    try {
      await check();
      if (deadline.aborted) break;
      consecutive += 1;
      if (consecutive === 2) {
        report(`Deployment siap: ${environment} ${version}`);
        return;
      }
    } catch (error) {
      consecutive = 0;
      lastProblem = error.message;
      report(`Deployment belum siap: ${lastProblem}`);
    }
    await sleep(intervalMs, undefined, { signal: deadline }).catch(() => {});
  }
  throw new Error(`Deployment belum siap setelah ${timeoutMs} ms: ${lastProblem}`);
}

if (import.meta.main) {
  const [base, environment, sha] = process.argv.slice(2);
  if (
    !base ||
    !["development", "production"].includes(environment) ||
    !/^[0-9a-f]{40}$/.test(sha ?? "")
  ) {
    throw new Error(
      "Pemakaian: node scripts/deployment-readiness.mjs <URL> <development|production> <full SHA>",
    );
  }
  const routes = [["/", "index.html"]];
  if (environment === "development") {
    routes.push(["/app/masuk", "app.html"], ["/portal/masuk", "app.html"]);
  }
  const pages = await Promise.all(
    routes.map(async ([path, file]) => {
      const html = await readFile(new URL(`../apps/web/dist/${file}`, import.meta.url), "utf8");
      const assets = assetPaths(html);
      if (
        !assets.some((asset) => asset.endsWith(".js")) ||
        !assets.some((asset) => asset.endsWith(".css"))
      ) {
        throw new Error(`${file}: build kandidat harus merujuk JavaScript dan CSS`);
      }
      return [path, assets];
    }),
  );
  await waitForDeployment({ base, environment, version: sha.slice(0, 7), pages });
}
