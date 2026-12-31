import { type PublicConsultantsResponse, publicConsultantsQuerySchema } from "@cic/contracts";
import { Hono } from "hono";
import type { HttpEnv } from "../../../platform/http/http-env";
import { validate } from "../../../platform/http/validate";
import type { PublicConsultantPage } from "../application/list-public-consultants";

export type PublicConsultantServices = {
  isOpen: boolean;
  listPublicConsultants: (page: number) => Promise<PublicConsultantPage>;
};

/**
 * Tanpa login. Sengaja tanpa cache, di server maupun browser: konsultan yang diarsipkan
 * atau disembunyikan harus langsung hilang, dan yang baru langsung tampil.
 */
export function createPublicConsultantRoutes(services: (env: Env) => PublicConsultantServices) {
  return new Hono<HttpEnv>().get(
    "/landing/consultants",
    validate("query", publicConsultantsQuerySchema),
    async (c) => {
      const { isOpen, listPublicConsultants } = services(c.env);
      const body: PublicConsultantsResponse = {
        data: isOpen
          ? await listPublicConsultants(c.req.valid("query").page)
          : { profiles: [], nextPage: null },
      };
      c.header("Cache-Control", "no-store");
      return c.json(body);
    },
  );
}
