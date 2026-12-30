import type { PublicConsultant, PublicConsultantsResponse } from "@cic/contracts";
import { Hono } from "hono";
import type { HttpEnv } from "../../../platform/http/http-env";
import { publicCache } from "../../../platform/http/public-cache";

export type PublicConsultantServices = {
  isOpen: boolean;
  listPublicConsultants: () => Promise<PublicConsultant[]>;
};

const respond = (profiles: PublicConsultant[]): PublicConsultantsResponse => ({
  data: { profiles },
});

/** Tanpa login. Gerbangnya diperiksa sebelum cache, jadi menutupnya langsung berlaku di server. */
export function createPublicConsultantRoutes(services: (env: Env) => PublicConsultantServices) {
  return new Hono<HttpEnv>().get(
    "/landing/consultants",
    async (c, next) => (services(c.env).isOpen ? next() : c.json(respond([]))),
    publicCache,
    async (c) => c.json(respond(await services(c.env).listPublicConsultants())),
  );
}
