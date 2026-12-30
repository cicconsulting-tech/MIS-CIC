import { describe, expect, it } from "vitest";
import { createTurnstileVerifier } from "./turnstile";

describe("Turnstile di runtime Workers", () => {
  const success = { success: true, hostname: "dev.example.test", action: "member-registration" };

  it("membangun request verifikasi yang diterima runtime", async () => {
    const verify = createTurnstileVerifier(
      "synthetic-fixture",
      success.hostname,
      async (url, init) => {
        const request = new Request(url, init);
        expect(request.method).toBe("POST");
        expect(request.redirect).toBe("manual");
        return Response.json(success);
      },
    );

    await expect(verify("fixture-token", "member-registration")).resolves.toBe(true);
  });

  it("menolak redirect meski respons berisi hasil verifikasi yang valid", async () => {
    const verify = createTurnstileVerifier(
      "synthetic-fixture",
      success.hostname,
      async (url, init) => {
        const request = new Request(url, init);
        expect(request.redirect).toBe("manual");
        return Response.json(success, {
          status: 307,
          headers: { Location: "https://untrusted.example.test/" },
        });
      },
    );

    await expect(verify("fixture-token", "member-registration")).rejects.toThrow(
      "Pemeriksaan Turnstile tidak tersedia.",
    );
  });
});
