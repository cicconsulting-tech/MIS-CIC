// Chrome tanpa dependency, lewat DevTools Protocol. Dipakai smoke test dan test pergantian versi.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";

const CANDIDATES = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
];

/** Memeriksa sampai benar atau waktunya habis; mengembalikan hasil terakhir. */
export async function waitUntil(check, timeout = 10_000) {
  const end = Date.now() + timeout;
  for (;;) {
    const result = await check();
    if (result || Date.now() > end) return result;
    await sleep(100);
  }
}

/** Browser dengan profil kosong, supaya tidak ada cache atau sesi dari pemakaian lain. */
export async function openBrowser() {
  const executable = CANDIDATES.find((file) => file && existsSync(file));
  if (!executable) throw new Error("Chrome tidak ditemukan. Isi CHROME_PATH dengan alamatnya.");
  const profile = mkdtempSync(path.join(tmpdir(), "cic-chrome-"));
  const child = spawn(
    executable,
    ["--headless=new", "--remote-debugging-port=0", "--no-first-run", `--user-data-dir=${profile}`],
    { stdio: "ignore" },
  );
  const exited = new Promise((resolve) => child.once("exit", resolve));
  const close = async () => {
    child.kill();
    await exited;
    // Bukan rmSync: di Windows ia langsung gagal selagi proses anak Chrome masih memegang foldernya.
    await rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  try {
    const file = path.join(profile, "DevToolsActivePort");
    const port = await waitUntil(
      () => existsSync(file) && readFileSync(file, "utf8").split("\n")[0],
      20_000,
    );
    if (!port) throw new Error("Chrome tidak siap dalam 20 detik.");
    return { newPage: () => openPage(port), close };
  } catch (error) {
    await close();
    throw error;
  }
}

async function openPage(port) {
  const response = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: "PUT" });
  const socket = new WebSocket((await response.json()).webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = () => reject(new Error("Tidak tersambung ke Chrome."));
  });
  let lastId = 0;
  let stubbed = "";
  const pending = new Map();
  const requestUrls = new Map();
  /** Yang terjadi sejak halaman terakhir dibuka lewat `goto`. */
  const seen = { responses: [], failures: [], exceptions: [] };
  socket.onmessage = ({ data }) => {
    const { id, result, error, method, params } = JSON.parse(data);
    if (id) {
      const { resolve, reject } = pending.get(id);
      pending.delete(id);
      if (error) reject(new Error(error.message));
      else resolve(result);
    } else if (method === "Network.requestWillBeSent")
      requestUrls.set(params.requestId, params.request.url);
    else if (method === "Network.responseReceived")
      seen.responses.push({
        url: params.response.url,
        status: params.response.status,
        mime: params.response.mimeType,
        type: params.type,
      });
    else if (method === "Network.loadingFailed" || method === "Network.loadingFinished") {
      const url = requestUrls.get(params.requestId);
      requestUrls.delete(params.requestId);
      if (method === "Network.loadingFailed" && !params.canceled)
        seen.failures.push({
          url,
          type: params.type,
          reason: params.blockedReason,
          error: params.errorText,
        });
    } else if (method === "Runtime.exceptionThrown")
      seen.exceptions.push(
        params.exceptionDetails.exception?.description ?? params.exceptionDetails.text,
      );
    else if (method === "Fetch.requestPaused")
      void send("Fetch.fulfillRequest", {
        requestId: params.requestId,
        responseCode: 200,
        responseHeaders: [{ name: "Content-Type", value: "text/javascript" }],
        body: Buffer.from(stubbed).toString("base64"),
      });
  };
  const send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = ++lastId;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
  for (const domain of ["Page", "Network", "Runtime"]) await send(`${domain}.enable`);
  // Tanpa ini, animasi di tab yang tidak di depan berhenti, dan yang ditunda tidak pernah tampil.
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });

  /** Hasil ekspresi, atau undefined selagi halamannya sedang berganti. */
  const evaluate = (expression) =>
    send("Runtime.evaluate", { expression }).then(
      ({ result }) => result.value,
      () => undefined,
    );
  return {
    seen,
    evaluate,
    clearCache: () => send("Network.clearBrowserCache"),
    pressEscape: async () => {
      const key = { key: "Escape", code: "Escape", windowsVirtualKeyCode: 27 };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...key });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
    },
    /** Menjawab alamat luar dengan skrip ini. CSP tetap diperiksa Chrome sebelum permintaannya dibuat. */
    stubScript: (urlPattern, script) => {
      stubbed = script;
      return send("Fetch.enable", { patterns: [{ urlPattern }] });
    },
    goto: async (url) => {
      for (const list of Object.values(seen)) list.length = 0;
      await send("Page.navigate", { url });
    },
    /** Teks yang benar-benar terlihat; pesan cadangan yang masih tersembunyi tidak ikut. */
    text: async () => (await evaluate("document.body?.innerText")) ?? "",
    waitFor: (expression, timeout) => waitUntil(() => evaluate(expression), timeout),
    close: () => {
      socket.close();
      return fetch(`http://127.0.0.1:${port}/json/close/${socket.url.split("/").at(-1)}`);
    },
  };
}
