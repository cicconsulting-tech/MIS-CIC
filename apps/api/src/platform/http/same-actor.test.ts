import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { Hono } from "hono";
import { describe, expect, it, vi } from "vitest";
import { handleError } from "./error-handler";
import type { HttpEnv } from "./http-env";
import { sameActor } from "./same-actor";

const save = vi.fn();
const app = new Hono<HttpEnv>()
  .use(async (c, next) => {
    c.set("requestId", "r1");
    c.set("actor", { userId: "pengguna-a", name: "A", realm: "internal", permissions: new Map() });
    await next();
  })
  .on(["GET", "POST"], "/", sameActor, (c) => {
    save();
    return c.body(null, 204);
  });
app.onError(handleError);
const send = (method: string, headers: Record<string, string>) =>
  app.request("/", { method, headers });
const post = (headers: Record<string, string>) => send("POST", headers);

describe("sameActor", () => {
  it("meneruskan penulisan dari pengguna yang membuka layarnya", async () => {
    save.mockClear();
    expect((await post({ [EXPECTED_ACTOR_HEADER]: "pengguna-a" })).status).toBe(204);
    expect(save).toHaveBeenCalledOnce();
  });

  it.each<[string, Record<string, string>]>([
    ["pengguna lain", { [EXPECTED_ACTOR_HEADER]: "pengguna-b" }],
    ["tanpa header", {}],
    ["header kosong", { [EXPECTED_ACTOR_HEADER]: "" }],
    ["dua pengguna sekaligus", { [EXPECTED_ACTOR_HEADER]: "pengguna-a, pengguna-b" }],
    ["huruf besar kecil berbeda", { [EXPECTED_ACTOR_HEADER]: "PENGGUNA-A" }],
  ])("menolak %s sebelum apa pun disimpan", async (_, headers) => {
    save.mockClear();
    const response = await post(headers);
    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: { code: "ACTOR_MISMATCH" } });
    expect(save).not.toHaveBeenCalled();
  });

  it.each(["GET", "HEAD"])("%s: hanya pembuka yang sama yang dilayani", async (method) => {
    save.mockClear();
    expect((await send(method, { [EXPECTED_ACTOR_HEADER]: "pengguna-b" })).status).toBe(409);
    expect((await send(method, {})).status).toBe(409);
    expect(save).not.toHaveBeenCalled();
    expect((await send(method, { [EXPECTED_ACTOR_HEADER]: "pengguna-a" })).status).toBe(204);
  });

  it("pembacaan tanpa penanda meminta halaman dimuat ulang, bukan ACTOR_MISMATCH", async () => {
    // Versi lama aplikasi bisa meminta tanpa henti bila menerima ACTOR_MISMATCH di sini.
    const { error } = (await (await send("GET", {})).json()) as { error: Record<string, string> };
    expect(error).toMatchObject({ code: "CONFLICT" });
    expect(error.message).toContain("Muat ulang halaman");
  });
});
