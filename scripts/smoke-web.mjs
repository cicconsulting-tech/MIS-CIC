// Smoke test tampilan setelah deploy: halaman benar-benar tergambar di Chrome, dan cache asetnya aman.
// Pemakaian: pnpm smoke:web https://alamat-aplikasi. Tanpa login, dan hanya membaca.
import { setTimeout as sleep } from "node:timers/promises";
import { openBrowser } from "./browser.mjs";

const base = process.argv[2] ?? "http://localhost:8787";
const timeout = () => ({ signal: AbortSignal.timeout(10_000) });
/** Versi baru butuh beberapa detik sampai ke semua lokasi Cloudflare. */
const ATTEMPTS = Number(process.env.SMOKE_ATTEMPTS ?? 3);
const PAUSE = 5_000;

const pages = [
  { path: "/", entry: "landing" },
  { path: "/app/masuk", entry: "app", login: "/auth/google/start" },
  { path: "/portal/masuk", entry: "app", login: "/auth/google/start?door=member" },
];
const MIME = { js: "javascript", css: "text/css" };
const extension = (url) => new URL(url).pathname.split(".").at(-1);

/** HTML selalu diperiksa ulang, aset utamanya tersimpan lama, dan 404 tidak pernah tersimpan lama. */
async function cacheProblems() {
  const problems = [];
  const expect = (isTrue, problem) => isTrue || problems.push(problem);
  const cacheOf = (response) => response.headers.get("Cache-Control") ?? "";
  for (const { path } of pages) {
    const page = await fetch(new URL(path, base), timeout());
    expect(/max-age=0|no-cache|no-store/.test(cacheOf(page)), `${path}: HTML boleh tersimpan`);
    const files = [...(await page.text()).matchAll(/"(\/build\/[^"]+)"/g)].map(([, file]) => file);
    expect(files.length > 0, `${path}: tidak menyebut aset`);
    for (const file of files) {
      const asset = await fetch(new URL(file, base), timeout());
      const mime = asset.headers.get("Content-Type") ?? "";
      expect(asset.status === 200, `${file}: status ${asset.status}`);
      expect(mime.includes(MIME[extension(asset.url)]), `${file}: jenis ${mime}`);
      expect(cacheOf(asset).includes("immutable"), `${file}: cache ${cacheOf(asset)}`);
    }
  }
  const missing = await fetch(new URL("/build/tidak-ada-00000000.js", base), timeout());
  expect(missing.status === 404, `aset yang tidak ada: status ${missing.status}`);
  const isKept = /immutable|max-age=[1-9]/.test(cacheOf(missing));
  expect(!isKept, `aset yang tidak ada ikut tersimpan: ${cacheOf(missing)}`);
  return problems;
}

/** Tombol Google hanya diperiksa bila servernya menawarkannya, misalnya bukan selagi login ditutup. */
const offersGoogle = () =>
  fetch(new URL("/auth/options", base), timeout())
    .then((response) => response.json())
    .then(({ data }) => data.google === true)
    .catch(() => false);

async function pageProblems(browser, { path, entry, login }, isGoogleOffered) {
  const page = await browser.newPage();
  try {
    await page.goto(new URL(path, base).href);
    const isDrawn = await page.waitFor(
      `document.documentElement.dataset.entry === "${entry}" &&
       !document.querySelector(".boot-fallback") && !!document.querySelector("#root h1")`,
    );
    const problems = isDrawn ? [] : ["halaman tidak tergambar"];
    if (isDrawn && login && isGoogleOffered) {
      const link = `!!document.querySelector('a[href="${login}"]')`;
      if (!(await page.waitFor(link))) problems.push(`tombol Google ke ${login} tidak ada`);
    }
    // Jawaban API sengaja tidak dinilai: /me memang 401 bagi yang belum masuk.
    for (const { url, status, mime } of page.seen.responses) {
      const expected = MIME[extension(url)];
      if (!expected || new URL(url).origin !== new URL(base).origin) continue;
      if (status >= 400 || !mime.includes(expected))
        problems.push(`${new URL(url).pathname}: status ${status}, jenis ${mime}`);
    }
    return [...problems, ...page.seen.failures, ...page.seen.exceptions];
  } finally {
    await page.close();
  }
}

async function check(name, find) {
  for (let attempt = 1; ; attempt += 1) {
    const problems = await find().catch((error) => [String(error)]);
    if (problems.length === 0) {
      console.log(`OK    ${name}${attempt > 1 ? ` (percobaan ${attempt})` : ""}`);
      return true;
    }
    console.log(`GAGAL ${name}, percobaan ${attempt}: ${problems.join("; ")}`);
    if (attempt === ATTEMPTS) return false;
    await sleep(PAUSE);
  }
}

const browser = await openBrowser();
try {
  const isGoogleOffered = await offersGoogle();
  if (!isGoogleOffered) console.log("LEWAT tombol Google: /auth/options tidak menawarkannya");
  const results = await Promise.all([
    check("cache aset", cacheProblems),
    ...pages.map((page) => check(page.path, () => pageProblems(browser, page, isGoogleOffered))),
  ]);
  process.exitCode = results.every(Boolean) ? 0 : 1;
} finally {
  await browser.close();
}
