import { readFile } from "node:fs/promises";
import { setTimeout as sleep } from "node:timers/promises";

const assetPaths = (html) =>
  [
    ...new Set([...html.matchAll(/"(\/build\/[\w.-]+\.(?:js|css))"/g)].map((match) => match[1])),
  ].sort();

function deploymentFailure(environment, version, problem) {
  return new Error(
    `Wrangler melaporkan kandidat ${environment} ${version} sudah terpasang, tetapi BELUM TERVALIDASI. ` +
      "Tidak ada rollback otomatis. Migration yang sudah berhasil dijalankan tetap berlaku. " +
      `Workflow gagal. Periksa deployment sebelum mengambil tindakan pemulihan. ${problem}`,
  );
}

export async function waitForDeployment({
  base,
  environment,
  version,
  pages,
  request = fetch,
  timeoutMs = 120_000,
  requestTimeoutMs = 10_000,
  intervalMs = 3_000,
  report = console.log,
}) {
  let expectedPages;
  try {
    expectedPages = await pages;
  } catch {
    throw deploymentFailure(
      environment,
      version,
      "Referensi aset build kandidat tidak bisa diperiksa.",
    );
  }
  const deadline = AbortSignal.timeout(timeoutMs);
  async function get(path, consume) {
    const requestDeadline = AbortSignal.timeout(requestTimeoutMs);
    try {
      const response = await request(new URL(path, base), {
        redirect: "manual",
        signal: AbortSignal.any([deadline, requestDeadline]),
      });
      return await consume(response);
    } catch {
      if (requestDeadline.aborted) throw new Error(`${path}: waktu permintaan habis`);
      if (deadline.aborted) throw new Error(`${path}: batas waktu readiness habis saat diperiksa`);
      throw new Error(`${path}: respons tidak dapat diambil atau dibaca`);
    }
  }

  async function check() {
    const healthPath = "/api/v1/health";
    const { status: healthStatus, data } = await get(healthPath, async (health) => ({
      status: health.status,
      data: health.status === 200 ? (await health.json())?.data : undefined,
    }));
    if (
      healthStatus !== 200 ||
      data?.environment !== environment ||
      data?.version !== version ||
      data?.status !== "ok" ||
      data?.checks?.database !== "ok"
    ) {
      throw new Error(
        `${healthPath}: status ${healthStatus}, membutuhkan ${environment} ${version} yang sehat`,
      );
    }

    const files = new Set();
    for (const [path, expected] of expectedPages) {
      const { status, isHtml, actual } = await get(path, async (page) => ({
        status: page.status,
        isHtml: page.headers.get("content-type")?.startsWith("text/html"),
        actual: assetPaths(await page.text()),
      }));
      if (status !== 200 || !isHtml) {
        throw new Error(`${path}: status ${status}, ${isHtml ? "HTML" : "MIME bukan HTML"}`);
      }
      if (actual.join("\n") !== expected.join("\n")) {
        throw new Error(`${path}: referensi aset berbeda dari build kandidat`);
      }
      for (const file of actual) files.add(file);
    }

    const failures = await Promise.all(
      [...files].map(async (file) => {
        try {
          const { status, mime } = await get(file, async (response) => {
            await response.body?.cancel();
            return { status: response.status, mime: response.headers.get("content-type") ?? "" };
          });
          const expected = file.endsWith(".js")
            ? /^(?:text|application)\/javascript\b/
            : /^text\/css\b/;
          const mimeMatches = expected.test(mime);
          return status === 200 && mimeMatches
            ? null
            : `${file}: status ${status}, ${mimeMatches ? "MIME sesuai" : "MIME tidak sesuai"}`;
        } catch (error) {
          return `${file}: ${error.message}`;
        }
      }),
    );
    const problems = failures.filter(Boolean);
    if (problems.length) throw new Error(problems.join("; "));
  }

  let consecutive = 0;
  let lastProblem;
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
      if (deadline.aborted && lastProblem) break;
      consecutive = 0;
      lastProblem = error.message;
      report(`Deployment belum siap: ${lastProblem}`);
    }
    await sleep(intervalMs, undefined, { signal: deadline }).catch(() => {});
  }
  throw deploymentFailure(
    environment,
    version,
    `Deployment belum siap setelah ${timeoutMs} ms: ${lastProblem ?? "pemeriksaan belum selesai"}`,
  );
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
  const pages = Promise.all(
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
