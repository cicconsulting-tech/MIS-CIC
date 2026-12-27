import type { DashboardSummary } from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requiresAny } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";

export type DashboardServices = { getSummary: (actor: Actor) => Promise<DashboardSummary> };

export function createDashboardRoutes(services: (env: Env) => DashboardServices): Hono<HttpEnv> {
  // Konsultan dan member tidak punya keduanya dengan cakupan all.
  const isCentral = requiresAny("all", "clients.read", "consultants.read");
  // Isinya milik satu orang, jadi pengguna yang membuka layarnya diperiksa sebelum ada yang dibaca.
  return new Hono<HttpEnv>().get("/summary", isCentral, sameActor, async (c) =>
    c.json({ data: await services(c.env).getSummary(c.get("actor")) }),
  );
}
