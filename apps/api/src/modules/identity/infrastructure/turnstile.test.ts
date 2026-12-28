import { describe, expect, it, vi } from "vitest";
import { createTurnstileVerifier } from "./turnstile";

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

  it("menolak kegagalan layanan secara terpisah", async () => {
    const send = vi.fn<typeof fetch>().mockResolvedValue(
      Response.json({
        success: false,
        "error-codes": ["internal-error"],
      }),
    );
    await expect(
      createTurnstileVerifier("synthetic-fixture", "dev.example.test", send)("fixture-token"),
    ).rejects.toThrow();
  });
});
