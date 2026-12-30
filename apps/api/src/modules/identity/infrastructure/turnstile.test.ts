import { describe, expect, it, vi } from "vitest";
import { createSecretCheck, createTurnstileVerifier } from "./turnstile";

describe("Turnstile Member", () => {
  it.each([
    [{ success: true, hostname: "dev.example.test", action: "member-registration" }, true],
    [{ success: true, hostname: "example.test", action: "member-registration" }, false],
    [{ success: true, hostname: "dev.example.test", action: "other" }, false],
    [{ success: false }, false],
  ])("memeriksa hasil dan konteks widget", async (body, accepted) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(body));
    const verify = createTurnstileVerifier("synthetic-fixture", "dev.example.test", send);
    await expect(verify("fixture-token")).resolves.toBe(accepted);
    expect(send).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST", redirect: "manual" }),
    );
  });

  it.each(["internal-error", "invalid-input-secret", "missing-input-secret"])(
    "%s bukan kesalahan pengunjung",
    async (code) => {
      const send = vi
        .fn<typeof fetch>()
        .mockResolvedValue(Response.json({ success: false, "error-codes": [code] }));
      await expect(
        createTurnstileVerifier("synthetic-fixture", "dev.example.test", send)("fixture-token"),
      ).rejects.toThrow();
    },
  );

  it.each([
    ["dikenal", { success: false, "error-codes": ["invalid-input-response"] }, true],
    ["salah atau kedaluwarsa", { success: false, "error-codes": ["invalid-input-secret"] }, false],
    ["kunci uji yang meluluskan token apa pun", { success: true }, false],
    ["dijawab tanpa alasan", { success: false }, false],
  ])("secret %s", async (_, body, accepted) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(body));
    await expect(createSecretCheck("synthetic-fixture", send)()).resolves.toBe(accepted);
  });

  it("secret yang salah dijawab Cloudflare dengan 400", async () => {
    const body = { success: false, "error-codes": ["invalid-input-secret"] };
    const send = vi
      .fn<typeof fetch>()
      .mockImplementation(async () => Response.json(body, { status: 400 }));
    await expect(createSecretCheck("synthetic-fixture", send)()).resolves.toBe(false);
    await expect(
      createTurnstileVerifier("synthetic-fixture", "a.test", send)("x"),
    ).rejects.toThrow();
  });

  it("secret dianggap belum siap bila Cloudflare tidak menjawab", async () => {
    const send = vi.fn<typeof fetch>().mockRejectedValue(new Error("putus"));
    await expect(createSecretCheck("synthetic-fixture", send)()).resolves.toBe(false);
  });
});
