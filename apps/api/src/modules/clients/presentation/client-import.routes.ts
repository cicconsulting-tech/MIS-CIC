import {
  type ClientImportRequest,
  type ClientImportResult,
  clientImportRequestSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { requireBulkData } from "../../../platform/http/require-bulk-data";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

export type ClientImportServices = {
  importClients: (actor: Actor, request: ClientImportRequest) => Promise<ClientImportResult[]>;
};

export function createClientImportRoutes(
  services: (env: Env) => ClientImportServices,
): Hono<HttpEnv> {
  return new Hono<HttpEnv>().post(
    "/",
    requires("clients.manage"),
    sameActor,
    requireBulkData("import", "klien"),
    validate("json", clientImportRequestSchema),
    async (c) =>
      c.json({ data: await services(c.env).importClients(c.get("actor"), c.req.valid("json")) }),
  );
}
