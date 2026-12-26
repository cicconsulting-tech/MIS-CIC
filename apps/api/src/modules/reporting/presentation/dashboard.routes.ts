import type { DashboardSummary } from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";

export type DashboardServices = { getSummary: (actor: Actor) => Promise<DashboardSummary> };

export function createDashboardRoutes(services: (env: Env) => DashboardServices): Hono<HttpEnv> {
  // Semua peran Tim Pusat memilikinya, dan Konsultan tidak. Cakupannya diperiksa per bagian.
  return new Hono<HttpEnv>().get("/summary", requires("clients.read"), async (c) =>
    c.json({ data: await services(c.env).getSummary(c.get("actor")) }),
  );
}
