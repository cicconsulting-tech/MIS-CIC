import { describe, expect, it, vi } from "vitest";
import { createTurnstileVerifier } from "./turnstile";

describe("Turnstile Member", () => {
  it.each([
    [{ success: true, hostname: "dev.example.test", action: "member-registration" }, true],
    [{ success: true, hostname: "example.test", action: "member-registration" }, false],
    [{ success: true, hostname: "dev.example.test", action: "other" }, false],
    [{ success: false }, false],
    [{ success: true, hostname: "dev.example.test", action: "registration-gate-open" }, false],
    [
      {
        success: true,
        hostname: "dev.example.test",
        action: "member-registration",
        metadata: { result_with_testing_key: true },
      },
      false,
    ],
  ])("memeriksa hasil dan konteks widget", async (body, accepted) => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(body));
    const verify = createTurnstileVerifier("synthetic-fixture", "dev.example.test", send);
    await expect(verify("fixture-token", "member-registration")).resolves.toBe(accepted);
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
        createTurnstileVerifier(
          "synthetic-fixture",
          "dev.example.test",
          send,
        )("fixture-token", "member-registration"),
      ).rejects.toThrow();
    },
  );

  it("secret yang salah, dijawab Cloudflare dengan 400, adalah gangguan layanan", async () => {
    const body = { success: false, "error-codes": ["invalid-input-secret"] };
    const send = vi.fn<typeof fetch>().mockResolvedValue(Response.json(body, { status: 400 }));
    await expect(
      createTurnstileVerifier("synthetic-fixture", "a.test", send)("x", "member-registration"),
    ).rejects.toThrow();
  });
});
