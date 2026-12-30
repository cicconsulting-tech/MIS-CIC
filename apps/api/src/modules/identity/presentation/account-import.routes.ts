import {
  type MemberImportRequest,
  type MemberImportResult,
  memberImportRequestSchema,
  type UserImportRequest,
  type UserImportResult,
  userImportRequestSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { requireBulkData } from "../../../platform/http/require-bulk-data";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

export type AccountImportServices = {
  importMembers: (actor: Actor, request: MemberImportRequest) => Promise<MemberImportResult[]>;
  importUsers: (actor: Actor, request: UserImportRequest) => Promise<UserImportResult[]>;
};

export function createAccountImportRoutes(
  services: (env: Env) => AccountImportServices,
): Hono<HttpEnv> {
  return new Hono<HttpEnv>()
    .post(
      "/members/import",
      requires("members.manage"),
      sameActor,
      requireBulkData("import", "member"),
      validate("json", memberImportRequestSchema),
      async (c) =>
        c.json({ data: await services(c.env).importMembers(c.get("actor"), c.req.valid("json")) }),
    )
    .post(
      "/admin/users/import",
      requires("users.manage"),
      sameActor,
      requireBulkData("import", "pengguna"),
      validate("json", userImportRequestSchema),
      async (c) =>
        c.json({ data: await services(c.env).importUsers(c.get("actor"), c.req.valid("json")) }),
    );
}
