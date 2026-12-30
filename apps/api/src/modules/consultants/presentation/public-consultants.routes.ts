import type { PublicConsultant, PublicConsultantsResponse } from "@cic/contracts";
import { Hono } from "hono";
import type { HttpEnv } from "../../../platform/http/http-env";

export type PublicConsultantServices = {
  isOpen: boolean;
  listPublicConsultants: () => Promise<PublicConsultant[]>;
};

/**
 * Tanpa login. Sengaja tanpa cache, di server maupun browser: persetujuan yang ditarik, profil yang
 * disembunyikan, dan akun yang dinonaktifkan harus langsung hilang.
 */
export function createPublicConsultantRoutes(services: (env: Env) => PublicConsultantServices) {
  return new Hono<HttpEnv>().get("/landing/consultants", async (c) => {
    const { isOpen, listPublicConsultants } = services(c.env);
    const body: PublicConsultantsResponse = {
      data: { profiles: isOpen ? await listPublicConsultants() : [] },
    };
    c.header("Cache-Control", "no-store");
    return c.json(body);
  });
}
