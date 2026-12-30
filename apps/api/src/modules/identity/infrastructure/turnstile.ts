import { z } from "zod";

const resultSchema = z.object({
  success: z.boolean(),
  hostname: z.string().optional(),
  action: z.string().optional(),
  "error-codes": z.array(z.string()).optional(),
});

/** Bukan kesalahan pengunjung: layanannya terganggu, atau secret-nya salah atau kedaluwarsa. */
const UNAVAILABLE = ["internal-error", "missing-input-secret", "invalid-input-secret"];

async function siteverify(secret: string, token: string, send: typeof fetch) {
  const response = await send("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret, response: token }),
    redirect: "manual",
    signal: AbortSignal.timeout(5_000),
  });
  if (!response.ok) throw new Error("Pemeriksaan Turnstile tidak tersedia.");
  const result = resultSchema.parse(await response.json());
  if (result["error-codes"]?.some((code) => UNAVAILABLE.includes(code)))
    throw new Error("Pemeriksaan Turnstile tidak tersedia.");
  return result;
}

type Settings = { siteKey: string | undefined; secret: string | undefined };

/** Null bila salah satu kuncinya belum ada, atau secret-nya terisi di tempat yang publik. */
export function createTurnstile({ siteKey, secret }: Settings, hostname: string) {
  if (!siteKey || !secret || siteKey === secret) return null;
  return {
    siteKey,
    verify: createTurnstileVerifier(secret, hostname),
    checkSecret: createSecretCheck(secret),
  };
}

export function createTurnstileVerifier(
  secret: string,
  hostname: string,
  send: typeof fetch = fetch,
): (token: string) => Promise<boolean> {
  return async (token) => {
    const result = await siteverify(secret, token, send);
    return (
      result.success && result.hostname === hostname && result.action === "member-registration"
    );
  };
}

/**
 * Apakah Cloudflare mengenal secret ini, ditanyakan dengan token yang pasti salah. Secret yang benar
 * menolak tokennya; kunci uji Cloudflare meluluskannya, jadi ikut ditolak. Pasangannya dengan site key
 * tidak bisa dibuktikan tanpa challenge sungguhan: itu diperiksa sebelum gerbang dibuka, di luar kode.
 */
export function createSecretCheck(secret: string, send: typeof fetch = fetch) {
  return async (): Promise<boolean> => {
    const result = await siteverify(secret, "pemeriksaan-secret", send).catch(() => null);
    return result?.success === false && !!result["error-codes"]?.includes("invalid-input-response");
  };
}
