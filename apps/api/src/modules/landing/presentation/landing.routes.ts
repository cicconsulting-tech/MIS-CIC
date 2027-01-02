import {
  type LandingSettings,
  type PublicLanding,
  type UpdateLanding,
  updateLandingSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { RateLimitedError } from "../../../kernel/app-error";
import { requires } from "../../../platform/http/authenticate";
import { clientNetwork } from "../../../platform/http/client-network";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

export type LandingSettingsServices = {
  get: (actor: Actor) => Promise<LandingSettings>;
  update: (actor: Actor, input: UpdateLanding) => Promise<LandingSettings>;
};

/** `requires` memeriksa izin; cakupan `all` diperiksa use case. */
export function createLandingSettingsRoutes(services: (env: Env) => LandingSettingsServices) {
  const canManage = requires("master-data.manage");
  return new Hono<HttpEnv>()
    .get("/landing", canManage, sameActor, async (c) =>
      c.json({ data: await services(c.env).get(c.get("actor")) }),
    )
    .put("/landing", canManage, sameActor, validate("json", updateLandingSchema), async (c) =>
      c.json({ data: await services(c.env).update(c.get("actor"), c.req.valid("json")) }),
    );
}

export type PublicLandingServices = {
  /** `false` bila pengunjung dari jaringan ini sudah terlalu sering meminta. */
  allowsRequest: (network: string) => Promise<boolean>;
  read: () => Promise<PublicLanding>;
};

/** Tanpa login. Satu baris lewat kunci utama, jadi tidak disimpan dan perubahannya langsung tampil. */
export function createPublicLandingRoutes(services: (env: Env) => PublicLandingServices) {
  return new Hono<HttpEnv>().get("/landing", async (c) => {
    const { allowsRequest, read } = services(c.env);
    c.header("Cache-Control", "no-store");
    if (!(await allowsRequest(clientNetwork(c.req.raw.headers)))) {
      c.header("Retry-After", "60");
      throw new RateLimitedError("Terlalu banyak permintaan. Coba lagi sebentar lagi.");
    }
    return c.json({ data: await read() });
  });
}
