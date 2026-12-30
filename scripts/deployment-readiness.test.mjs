import assert from "node:assert/strict";
import { test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { waitForDeployment } from "./deployment-readiness.mjs";

const paths = ["/", "/app/masuk", "/portal/masuk"];
const js = "/build/app-12345678.js";
const css = "/build/global-87654321.css";
const assets = [js, css];
const healthPath = "/api/v1/health";

function healthyWorker(overrides = {}) {
  return Response.json({
    data: {
      environment: "development",
      version: "1234567",
      status: "ok",
      checks: { database: "ok" },
      ...overrides,
    },
  });
}

function candidateHtml(status = 200) {
  return new Response(`<script src="${js}"></script><link rel="stylesheet" href="${css}">`, {
    status,
    headers: { "content-type": "text/html" },
  });
}

function simulate(respond, { timeoutMs = 2_000, requestTimeoutMs } = {}) {
  let round = 0;
  const reports = [];
  const ready = waitForDeployment({
    base: "https://readiness.example",
    environment: "development",
    version: "1234567",
    pages: paths.map((path) => [path, assets]),
    intervalMs: 1,
    timeoutMs,
    requestTimeoutMs,
    report: (message) => reports.push(message),
    request: async ({ pathname }, { signal }) => {
      if (pathname === healthPath) round += 1;
      const override = respond(round, pathname, signal);
      if (override) return override;
      if (pathname === healthPath) return healthyWorker();
      if (paths.includes(pathname)) return candidateHtml();
      assert(assets.includes(pathname));
      return new Response(null, {
        headers: { "content-type": pathname === js ? "text/javascript" : "text/css" },
      });
    },
  });
  return { ready, reports, rounds: () => round };
}

test("menunggu Worker kandidat, HTML baru dan aset, lalu memerlukan dua putaran konsisten", async () => {
  const run = simulate((round, path) => {
    if (round === 1 && path === healthPath) {
      return healthyWorker({ version: "7654321" });
    }
    if (round === 2 && path === "/app/masuk") {
      return new Response('<script src="/build/app-OLD.js"></script>', {
        headers: { "content-type": "text/html" },
      });
    }
    if (round === 4 && path === js) {
      return new Response("Not found", { status: 404, headers: { "content-type": "text/html" } });
    }
  });
  await run.ready;
  assert.equal(run.rounds(), 6);
  assert.match(run.reports[0], /health/);
  assert.match(run.reports[1], /\/app\/masuk.*build kandidat/);
  assert.match(run.reports[2], /status 404, MIME tidak sesuai/);
});

test("deployment konsisten langsung lulus setelah dua putaran", async () => {
  const run = simulate(() => undefined);
  await run.ready;
  assert.equal(run.rounds(), 2);
  assert.deepEqual(run.reports, ["Deployment siap: development 1234567"]);
});

test("fallback HTML dengan status 200 pada URL CSS tetap gagal sampai batas waktu", async () => {
  const run = simulate(
    (_round, path) =>
      path === css
        ? new Response("Fallback", { headers: { "content-type": "text/html" } })
        : undefined,
    { timeoutMs: 150 },
  );
  await assert.rejects(
    run.ready,
    /setelah 150 ms.*global-87654321\.css: status 200, MIME tidak sesuai/,
  );
});

for (const [name, overrides] of [
  ["menolak SHA Worker lama yang sehat", { version: "7654321" }],
  ["menolak environment yang berbeda", { environment: "production" }],
  ["menolak database yang tidak sehat", { checks: { database: "error" } }],
]) {
  test(name, async () => {
    const run = simulate((round, path) =>
      round === 1 && path === healthPath ? healthyWorker(overrides) : undefined,
    );
    await run.ready;
    assert.equal(run.rounds(), 3);
    assert.match(run.reports[0], /\/api\/v1\/health: status 200/);
  });
}

test("menolak status aset 404 walaupun MIME benar", async () => {
  const run = simulate((round, path) =>
    round === 1 && path === js
      ? new Response(null, { status: 404, headers: { "content-type": "text/javascript" } })
      : undefined,
  );
  await run.ready;
  assert.equal(run.rounds(), 3);
  assert.match(run.reports[0], /app-12345678\.js: status 404, MIME sesuai/);
});

test("menolak status HTML 503 walaupun referensi cocok", async () => {
  const run = simulate((round, path) =>
    round === 1 && path === "/app/masuk" ? candidateHtml(503) : undefined,
  );
  await run.ready;
  assert.equal(run.rounds(), 3);
  assert.match(run.reports[0], /\/app\/masuk: status 503/);
});

for (const route of [healthPath, "/portal/masuk"]) {
  test(`timeout per permintaan menyebut ${route}`, async () => {
    const run = simulate(
      (round, path, signal) =>
        round === 1 && path === route ? sleep(10_000, undefined, { signal }) : undefined,
      { requestTimeoutMs: 20 },
    );
    await assert.doesNotReject(run.ready);
    assert.equal(run.rounds(), 3);
    assert.equal(run.reports[0], `Deployment belum siap: ${route}: waktu permintaan habis`);
  });
}

test("kegagalan readiness menjelaskan kandidat terpasang dan pemulihan", async () => {
  const run = simulate((_round, path) => (path === "/" ? candidateHtml(503) : undefined), {
    timeoutMs: 100,
  });
  await assert.rejects(run.ready, (error) => {
    assert.match(
      error.message,
      /Wrangler melaporkan kandidat development 1234567 sudah terpasang, tetapi BELUM TERVALIDASI/,
    );
    assert.match(error.message, /Tidak ada rollback otomatis/);
    assert.match(error.message, /Migration yang sudah berhasil dijalankan tetap berlaku/);
    assert.match(
      error.message,
      /Workflow gagal\. Periksa deployment sebelum mengambil tindakan pemulihan/,
    );
    return true;
  });
});

test("deadline tidak menimpa lastProblem dari putaran sebelumnya", async () => {
  const run = simulate(
    (round, path, signal) => {
      if (round === 1 && path === "/app/masuk") return candidateHtml(503);
      if (round > 1 && path === healthPath) return sleep(10_000, undefined, { signal });
    },
    { timeoutMs: 100 },
  );
  await assert.rejects(run.ready, /setelah 100 ms: \/app\/masuk: status 503/);
  assert.equal(run.rounds(), 2);
});

test("diagnostik mengabaikan detail sensitif dari error transport dan header", async () => {
  const run = simulate((round, path) => {
    if (round === 1 && path === healthPath) return Promise.reject(new Error("secret-token"));
    if (round === 2 && path === js) {
      return new Response(null, { headers: { "content-type": "secret-header" } });
    }
  });
  await run.ready;
  assert.equal(run.rounds(), 4);
  assert.match(run.reports[0], /\/api\/v1\/health: respons tidak dapat diambil atau dibaca/);
  assert.match(run.reports[1], /MIME tidak sesuai/);
  assert.doesNotMatch(run.reports.join("\n"), /secret-token|secret-header/);
});
