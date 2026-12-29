// Pergantian versi di Chrome: tab lama, HTML baru dengan aset lama, dan rollback. Memakai hasil
// `pnpm build` dan Asset Worker Cloudflare yang sebenarnya, lewat Wrangler di komputer ini saja.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { openBrowser, waitUntil } from "./browser.mjs";
import { parseConfig } from "./deploy-config.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const dist = path.join(root, "apps/web/dist");
const requireApi = createRequire(path.join(root, "apps/api/package.json"));
const { assets } = parseConfig(readFileSync(path.join(root, "apps/api/wrangler.jsonc"), "utf8"));

/** Lebih lama dari jeda pesan cadangan di global.css. */
const FALLBACK = 12_000;
const BLOCKED = "Halaman belum berhasil dimuat";
const CRASHED = "Halaman ini gagal ditampilkan";
const productionSha = "7".repeat(40);

/** Versi B: isinya sama, tetapi semua nama asetnya berbeda, seperti sesudah kode berubah. */
function copyAsVersionB(folder) {
  cpSync(dist, folder, { recursive: true });
  const build = path.join(folder, "build");
  const names = readdirSync(build).filter((name) => /\.(js|css)$/.test(name));
  const renamed = (name) => name.replace(/\.(js|css)$/, "B.$1");
  const files = [
    ...["_headers", "index.html", "app.html", "404.html"].map((name) => path.join(folder, name)),
    ...names.map((name) => path.join(build, name)),
  ];
  for (const file of files) {
    let text = readFileSync(file, "utf8");
    for (const name of names) text = text.replaceAll(name, renamed(name));
    writeFileSync(file, text);
  }
  for (const name of names) renameSync(path.join(build, name), path.join(build, renamed(name)));
}

const json = (status, body) => ({ status, body: JSON.stringify(body) });
const api = {
  "/api/v1/me": json(401, {
    error: { code: "UNAUTHENTICATED", message: "Belum masuk.", requestId: "uji" },
  }),
  "/auth/options": json(200, { data: { google: true, localUsers: [] } }),
  "/api/v1/public/registration": json(200, { data: { isOpen: false } }),
};

let temporary;
let workers;
let browser;
let server;
let base;
/** Versi yang menjawab HTML, JavaScript, dan CSS; `keep404` meniru aturan cache lama. */
let live;
let requests;

const serve = (
  html,
  { js = html, css = js, keep404 = false, beacon = false, contained = false, unblocked } = {},
) => {
  live = { html, js, css, keep404, beacon, contained, unblocked };
  requests = [];
};

before(
  async () => {
    assert.ok(existsSync(path.join(dist, "app.html")), "Jalankan pnpm build lebih dulu.");
    process.env.WRANGLER_SEND_METRICS = "false";
    temporary = mkdtempSync(path.join(tmpdir(), "cic-versi-"));
    copyAsVersionB(path.join(temporary, "dist-b"));
    const start = async (name, directory) => {
      const folder = path.join(temporary, name);
      mkdirSync(folder);
      const config = path.join(folder, "wrangler.json");
      writeFileSync(
        config,
        JSON.stringify({
          name: `versi-${name}`,
          compatibility_date: "2026-12-01",
          assets: { directory, not_found_handling: assets.not_found_handling },
        }),
      );
      const worker = await requireApi("wrangler").unstable_startWorker({
        config,
        dev: { server: { port: 0 }, inspector: false, watch: false, logLevel: "error" },
      });
      return { worker, url: await worker.url };
    };
    const [a, b, opened] = await Promise.all([
      start("a", dist),
      start("b", path.join(temporary, "dist-b")),
      openBrowser(),
    ]);
    workers = { a, b };
    browser = opened;
    server = createServer(async (request, response) => {
      const { pathname } = new URL(request.url, "http://uji");
      requests.push(pathname);
      const answer =
        live.contained && pathname === "/api/v1/health"
          ? json(200, {
              data: {
                environment: "production",
                version: productionSha.slice(0, 7),
                status: "ok",
                checks: { database: "ok" },
              },
            })
          : live.contained && pathname !== live.unblocked && /^\/(auth|api)\//.test(pathname)
            ? json(403, {})
            : api[pathname];
      if (answer) {
        response.writeHead(answer.status, { "Content-Type": "application/json" });
        return response.end(answer.body);
      }
      const kind = pathname.startsWith("/build/") ? pathname.split(".").at(-1) : "html";
      const upstream = await fetch(new URL(request.url, workers[live[kind] ?? live.html].url), {
        redirect: "manual",
        headers: { "Sec-Fetch-Mode": request.headers["sec-fetch-mode"] ?? "" },
      });
      const headers = Object.fromEntries(upstream.headers);
      for (const name of ["content-encoding", "content-length", "transfer-encoding"])
        delete headers[name];
      if (live.keep404 && upstream.status === 404)
        headers["cache-control"] = "public, max-age=31536000, immutable";
      if (live.contained) headers["x-robots-tag"] = "noindex";
      if (live.beacon && headers["content-type"]?.startsWith("text/html")) {
        const html = (await upstream.text()).replace(
          "</body>",
          '<script type="module" src="https://static.cloudflareinsights.com/beacon.min.js/test"></script></body>',
        );
        response.writeHead(upstream.status, headers);
        return response.end(html);
      }
      response.writeHead(upstream.status, headers);
      response.end(Buffer.from(await upstream.arrayBuffer()));
    }).listen(0, "127.0.0.1");
    await once(server, "listening");
    base = `http://127.0.0.1:${server.address().port}`;
  },
  { timeout: 60_000 },
);

after(async () => {
  server?.closeAllConnections();
  server?.close();
  await browser?.close();
  await Promise.all(Object.values(workers ?? {}).map(({ worker }) => worker.dispose()));
  if (temporary) rmSync(temporary, { recursive: true, force: true, maxRetries: 10 });
});

/** Halaman baru tanpa cache, supaya test tidak bergantung pada yang berjalan sebelumnya. */
const newPage = async () => {
  const page = await browser.newPage();
  await page.clearCache();
  return page;
};
const visible = async (page, text, timeout) => {
  await page.waitFor(`document.body?.innerText.includes(${JSON.stringify(text)})`, timeout);
  assert.ok((await page.text()).includes(text), `"${text}" tidak tampil: ${await page.text()}`);
};
const htmlRequests = () => requests.filter((url) => /^\/(app|portal)(\/|$)/.test(url)).length;
/** Aset utama yang disebut HTML sebuah versi. */
const mainAssets = (folder) =>
  [...readFileSync(path.join(folder, "app.html"), "utf8").matchAll(/"(\/build\/[^"]+)"/g)].map(
    ([, file]) => file,
  );
/**
 * Menunggu halaman selesai dimuat dan setiap skripnya dijawab 404, dari server atau cache. Untuk CSS
 * yang 404, Chrome hanya melaporkan pembatalan, jadi penandanya halaman yang selesai dimuat.
 */
const settled404 = async (page, files) => {
  const scripts = files.filter((file) => file.endsWith(".js"));
  const isPending = (file) =>
    !page.seen.responses.some(
      ({ url, status }) => status === 404 && new URL(url).pathname === file,
    );
  assert.ok(await page.waitFor(`document.readyState === "complete"`));
  await waitUntil(() => !scripts.some(isPending));
  assert.deepEqual(scripts.filter(isPending), [], "skrip belum dijawab 404");
};
/** Status setiap berkas menurut `fetch` di halaman itu, sesudah isinya selesai dibaca. */
const statuses = async (page, files, options) => {
  await page.evaluate(`
    window.statuses = undefined;
    Promise.all(${JSON.stringify(files)}.map((file) =>
      fetch(file, ${JSON.stringify(options)}).then(
        (response) => response.arrayBuffer().then(() => response.status),
        () => "tidak ada",
      ),
    )).then((all) => { window.statuses = JSON.stringify(all); });
    0;
  `);
  return JSON.parse((await page.waitFor("window.statuses")) ?? "null");
};
const click = (page, find) => page.evaluate(`(${find}).click()`);
const reloadButton = `[...document.querySelectorAll("button")].find((b) => b.textContent === "Muat ulang")`;

test("cache: HTML diperiksa ulang, aset utama disimpan, 404 tidak", async () => {
  serve("a");
  const cache = async (url) => {
    const response = await fetch(new URL(url, base));
    await response.arrayBuffer();
    return [response.status, response.headers.get("cache-control")];
  };
  const checked = "public, max-age=0, must-revalidate";
  const kept = "public, max-age=31536000, immutable";
  for (const page of ["/", "/app/masuk", "/portal/masuk"])
    assert.deepEqual(await cache(page), [200, checked], page);
  const html = ["app.html", "index.html"].map((file) =>
    readFileSync(path.join(dist, file), "utf8"),
  );
  const main = [...html.join("").matchAll(/"(\/build\/[^"]+)"/g)].map(([, file]) => file);
  assert.ok(main.length >= 4);
  for (const file of main) assert.deepEqual(await cache(file), [200, kept], file);
  const other = readdirSync(path.join(dist, "build")).find((name) => name.startsWith("LoginPage-"));
  assert.deepEqual(await cache(`/build/${other}`), [200, checked]);
  assert.deepEqual(await cache("/build/app-00000000.js"), [404, checked]);
  // Alamat lama juga tidak menyimpan 404 lagi.
  assert.deepEqual(await cache("/assets/app-00000000.js"), [404, checked]);
  // Batas Cloudflare 100 aturan per berkas.
  const rules = readFileSync(path.join(dist, "_headers"), "utf8").match(/^(\/|https:)\S*$/gm);
  assert.ok(rules.length < 50, `${rules.length} aturan`);
});

for (const [from, to] of [
  ["a", "b"],
  ["b", "a"],
]) {
  test(`tab versi ${from} saat versi ${to} terpasang: diberi tahu, lalu pulih`, async () => {
    serve(from);
    const page = await newPage();
    await page.goto(`${base}/app/masuk`);
    await visible(page, "Portal Tim & Konsultan");
    serve(to);
    await click(page, `document.querySelector('a[href="/portal/masuk"]')`);
    await visible(page, CRASHED);
    await sleep(1_500);
    assert.equal(htmlRequests(), 0, "halaman memuat ulang sendiri");
    await click(page, reloadButton);
    await page.waitFor(`!!document.querySelector('a[href="/auth/google/start?door=member"]')`);
    assert.ok(!(await page.text()).includes(CRASHED));
    assert.equal(htmlRequests(), 1);
    await page.close();
  });
}

test("HTML baru dengan aset yang belum tersedia: ada pesan dan tautan, lalu pulih", async () => {
  serve("b", { js: "a" });
  const pages = await Promise.all([newPage(), newPage(), newPage()]);
  await Promise.all(
    ["/", "/app/masuk", "/portal/masuk"].map((url, index) => pages[index].goto(base + url)),
  );
  const [, internal, member] = pages;
  await Promise.all(pages.map((page) => visible(page, BLOCKED, FALLBACK)));
  assert.equal(htmlRequests(), 2, "halaman memuat ulang sendiri");
  serve("b");
  for (const page of pages) await click(page, `document.querySelector("a[href='']")`);
  await visible(internal, "Portal Tim & Konsultan");
  await member.waitFor(`!!document.querySelector('a[href="/auth/google/start?door=member"]')`);
  for (const page of pages) {
    assert.ok(await page.waitFor(`!document.querySelector(".boot-fallback")`));
    await page.close();
  }
});

test("pesan cadangan ditunda selagi JavaScript belum datang, dan hilang saat halaman tergambar", async () => {
  serve("b", { js: "a", css: "b" });
  const page = await newPage();
  await page.goto(`${base}/app/masuk`);
  // Sesudah CSS dimuat; sebelumnya browser belum menggambar apa pun.
  assert.ok(await page.waitFor(`document.readyState === "complete"`));
  assert.ok(await page.evaluate(`!!document.querySelector(".boot-fallback")`));
  assert.ok(!(await page.text()).includes(BLOCKED), "pesannya tampil terlalu cepat");
  await visible(page, BLOCKED, FALLBACK);
  serve("b");
  await click(page, `document.querySelector("a[href='']")`);
  await visible(page, "Portal Tim & Konsultan");
  assert.ok(!(await page.text()).includes(BLOCKED));
  await page.close();
});

test("pembanding: cache lama tetap rusak ketika pengguna kembali ke halaman login", async () => {
  serve("b", { js: "a", keep404: true });
  const page = await newPage();
  // Nama host lain, supaya tidak memakai cache dari test sebelumnya.
  const login = `${base.replace("127.0.0.1", "localhost")}/app/masuk`;
  await page.goto(login);
  await visible(page, BLOCKED, FALLBACK);
  // Pesannya tampil begitu HTML terbaca, karena CSS yang menundanya juga 404. Jadi pesan itu bukan
  // tanda bahwa 404 sudah diterima, apalagi tersimpan: Chrome membatalkan unduhan skrip yang dijawab
  // 404, dan hanya menyimpannya bila isinya kebetulan sudah selesai. Karena itu setiap berkas dibaca
  // sampai selesai dengan aturan lama, lalu cache-nya ditanya langsung sebelum versinya diganti.
  const files = mainAssets(path.join(temporary, "dist-b"));
  const missing = files.map(() => 404);
  await settled404(page, files);
  assert.deepEqual(await statuses(page, files, {}), missing);
  const stored = { cache: "only-if-cached", mode: "same-origin" };
  assert.deepEqual(await statuses(page, files, stored), missing, "404 belum tersimpan");
  serve("b");
  // Entri baru memakai cache aset normal. Reload URL yang sama dapat melakukan revalidasi.
  await page.evaluate("window.isOld = true");
  await page.goto(`${login}?gagal=dibatalkan`);
  assert.ok(await page.waitFor(`!window.isOld && document.readyState === "complete"`));
  assert.equal(htmlRequests(), 1);
  // Server sudah punya semua berkasnya, tetapi browser tetap memakai 404 yang tersimpan.
  await settled404(page, files);
  assert.deepEqual(
    requests.filter((url) => files.includes(url)),
    [],
  );
  await visible(page, BLOCKED, FALLBACK);
  assert.ok(!(await page.text()).includes("Portal Tim & Konsultan"));
  await page.close();
});

test("smoke:web mengabaikan beacon CSP opsional, menolak halaman kosong dan containment terbuka", async () => {
  const smoke = async (...options) => {
    const child = spawn(process.execPath, ["scripts/smoke-web.mjs", base, ...options], {
      cwd: root,
      env: { ...process.env, SMOKE_ATTEMPTS: "1" },
    });
    let output = "";
    child.stdout.on("data", (data) => {
      output += data;
    });
    const [code] = await once(child, "exit");
    return { code, output };
  };
  serve("a", { beacon: true });
  const healthy = await smoke();
  assert.equal(healthy.code, 0, healthy.output);
  serve("b", { js: "a" });
  const broken = await smoke();
  assert.equal(broken.code, 1, broken.output);
  assert.match(broken.output, /GAGAL \/app\/masuk/);
  serve("a", { contained: true });
  const contained = await smoke("--contained-production", productionSha);
  assert.equal(contained.code, 0, contained.output);
  assert.ok(!requests.includes("/app/masuk"));
  serve("a", { contained: true, unblocked: "/auth/options" });
  const open = await smoke("--contained-production", productionSha);
  assert.equal(open.code, 1, open.output);
  assert.match(open.output, /\/auth\/options: containment seharusnya 403/);
});
