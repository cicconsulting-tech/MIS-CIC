import { type PublicConsultantsResponse, publicConsultantsQuerySchema } from "@cic/contracts";
import { Hono } from "hono";
import { RateLimitedError } from "../../../kernel/app-error";
import { clientNetwork } from "../../../platform/http/client-network";
import type { HttpEnv } from "../../../platform/http/http-env";
import { validate } from "../../../platform/http/validate";

export type PublicConsultantServices = {
  isOpen: boolean;
  /** `false` bila pengunjung dari jaringan ini sudah terlalu sering meminta. */
  allowsRequest: (network: string) => Promise<boolean>;
  /** Isi jawaban sebagai JSON; `null` bila sedang terlalu ramai. */
  readDirectory: (page: number) => Promise<string | null>;
};

const CLOSED: PublicConsultantsResponse = { data: { profiles: [], nextPage: null } };

/**
 * Tanpa login. Browser tidak menyimpan jawabannya. Simpanan di server hanya berlaku untuk versi data
 * yang sama, dan gerbangnya diperiksa lebih dulu, jadi yang diarsipkan atau ditutup langsung hilang.
 */
export function createPublicConsultantRoutes(services: (env: Env) => PublicConsultantServices) {
  return new Hono<HttpEnv>().get(
    "/landing/consultants",
    validate("query", publicConsultantsQuerySchema),
    async (c) => {
      const { isOpen, allowsRequest, readDirectory } = services(c.env);
      c.header("Cache-Control", "no-store");
      if (!isOpen) return c.json(CLOSED);
      const allowed = await allowsRequest(clientNetwork(c.req.raw.headers));
      const body = allowed ? await readDirectory(c.req.valid("query").page) : null;
      if (body === null) {
        c.header("Retry-After", "60");
        throw new RateLimitedError("Terlalu banyak permintaan. Coba lagi sebentar lagi.");
      }
      return c.body(body, 200, { "Content-Type": "application/json" });
    },
  );
}
