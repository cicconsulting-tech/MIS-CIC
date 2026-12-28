import { z } from "zod";

const resultSchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional(),
});

export function createTurnstileVerifier(
  secret: string,
  hostname: string,
  send: typeof fetch = fetch,
): (token: string) => Promise<boolean> {
  return async (token) => {
    const response = await send("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      redirect: "manual",
      signal: AbortSignal.timeout(5_000),
    });
    if (!response.ok) throw new Error("Pemeriksaan Turnstile tidak tersedia.");
    const result = resultSchema.parse(await response.json());
    if (result["error-codes"]?.includes("internal-error"))
      throw new Error("Pemeriksaan Turnstile tidak tersedia.");
    return (
      result.success && result.hostname === hostname && result.action === "member-registration"
    );
  };
}
