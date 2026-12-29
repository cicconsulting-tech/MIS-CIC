import assert from "node:assert/strict";
import { test } from "node:test";
import { waitForDeployment } from "./deployment-readiness.mjs";

const paths = ["/", "/app/masuk", "/portal/masuk"];
const js = "/build/app-12345678.js";
const css = "/build/global-87654321.css";
const assets = [js, css];

function simulate(respond, timeoutMs = 2_000) {
  let round = 0;
  const reports = [];
  const ready = waitForDeployment({
    base: "https://readiness.example",
    environment: "development",
    version: "1234567",
    pages: paths.map((path) => [path, assets]),
    intervalMs: 1,
    timeoutMs,
    report: (message) => reports.push(message),
    request: async ({ pathname }) => {
      if (pathname === "/api/v1/health") round += 1;
      const override = respond(round, pathname);
      if (override) return override;
      if (pathname === "/api/v1/health") {
        return Response.json({
          data: {
            environment: "development",
            version: "1234567",
            status: "ok",
            checks: { database: "ok" },
          },
        });
      }
      if (paths.includes(pathname)) {
        return new Response(`<script src="${js}"></script><link rel="stylesheet" href="${css}">`, {
          headers: { "content-type": "text/html" },
        });
      }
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
    if (round === 1 && path === "/api/v1/health") {
      return Response.json({ data: { version: "7654321" } });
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
  assert.match(run.reports[2], /status 404, jenis text\/html/);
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
    150,
  );
  await assert.rejects(
    run.ready,
    /setelah 150 ms.*global-87654321\.css: status 200, jenis text\/html/,
  );
});
