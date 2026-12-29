import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { handleError } from "./error-handler";
import type { HttpEnv } from "./http-env";
import { validate } from "./validate";

/** Mengirim `body` lewat `validate("json")`, dan mencatat apa yang sampai ke handler. */
async function send(contentType: string | readonly string[], body: unknown = { name: "Uji" }) {
  const handler = vi.fn();
  const app = new Hono<HttpEnv>();
  app.onError(handleError);
  app.post("/", validate("json", z.strictObject({ name: z.string().min(1) })), (c) => {
    handler(c.req.valid("json"));
    return c.body(null, 204);
  });
  const headers = new Headers();
  for (const value of [contentType].flat()) headers.append("Content-Type", value);
  const { status } = await app.request("/", {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return { status, handler };
}

describe("Content-Type pada isi JSON", () => {
  /*
   * GHSA-fp85-3h2p-83r3: Hono 5.0.3 dan 5.0.4 memeriksa header ini dengan waktu kuadratik. Header
   * sepanjang ini butuh sekitar 9 detik di sana, dan kurang dari 1 ms sesudah diperbaiki, jadi batas
   * 1 detik tidak bergantung pada cepatnya komputer.
   */
  it("header dengan banyak tanda kutip yang tidak ditutup tidak menahan server", async () => {
    const crafted = `application/json; a=${'"\\'.repeat(32_768)}`;
    const start = performance.now();
    const { status, handler } = await send(crafted);
    expect(performance.now() - start).toBeLessThan(1_000);
    expect(status).toBe(204);
    expect(handler).toHaveBeenCalledWith({ name: "Uji" });
  }, 30_000);

  it.each([
    "application/json",
    "application/json; charset=utf-8",
    "Application/JSON;charset=UTF-8",
    'application/json; a="b, c"',
  ])("menerima %s", async (contentType) => {
    const { status, handler } = await send(contentType);
    expect(status).toBe(204);
    expect(handler).toHaveBeenCalledWith({ name: "Uji" });
  });

  it.each([
    ["application/json, text/plain"],
    ["text/plain, application/json"],
    [["application/json", "text/plain"]],
    [["text/plain", "application/json"]],
    ["text/plain"],
    ["application/x-www-form-urlencoded"],
    ["application/problem+json"],
    [""],
  ])("menolak %j walau isinya benar", async (contentType) => {
    const { status, handler } = await send(contentType);
    expect(status).toBe(400);
    expect(handler).not.toHaveBeenCalled();
  });

  // Bentuk header apa pun yang diterima tidak boleh membuat pemeriksaan isinya terlewat.
  it.each([
    "application/json",
    'application/json; a="b, c"',
    "application/json; a=1, text/plain",
    `application/json; a=${'"\\'.repeat(64)}`,
  ])("tetap memeriksa isi untuk %s", async (contentType) => {
    for (const body of [{}, { name: "" }, { name: "Uji", role: "super-admin" }, null]) {
      const { status, handler } = await send(contentType, body);
      expect(status).toBe(400);
      expect(handler).not.toHaveBeenCalled();
    }
  });
});
