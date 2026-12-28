import {
  type MemberFilterOptions,
  type MemberPage,
  type MemberSearch,
  memberSearchSchema,
  memberVersionSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

export type MemberServices = {
  searchMembers: (actor: Actor, search: MemberSearch) => Promise<MemberPage>;
  listFilterOptions: (actor: Actor) => Promise<MemberFilterOptions>;
  changeStatus: (
    actor: Actor,
    id: string,
    to: "active" | "disabled",
    version: number,
  ) => Promise<{ id: string; version: number }>;
};

export function createMemberRoutes(services: (env: Env) => MemberServices): Hono<HttpEnv> {
  const canRead = requires("members.read");
  const canManage = requires("members.manage");
  const versioned = validate("json", memberVersionSchema);

  return (
    new Hono<HttpEnv>()
      // Membaca, tetapi lewat POST: nama dan nomor yang dicari tidak boleh ada di alamat.
      .post("/search", canRead, sameActor, validate("json", memberSearchSchema), async (c) =>
        c.json(await services(c.env).searchMembers(c.get("actor"), c.req.valid("json"))),
      )
      .get("/filter-options", canRead, sameActor, async (c) =>
        c.json({ data: await services(c.env).listFilterOptions(c.get("actor")) }),
      )
      .post("/:id/disable", canManage, sameActor, versioned, async (c) => {
        const { changeStatus } = services(c.env);
        const { version } = c.req.valid("json");
        const data = await changeStatus(c.get("actor"), c.req.param("id"), "disabled", version);
        return c.json({ data });
      })
      .post("/:id/enable", canManage, sameActor, versioned, async (c) => {
        const { changeStatus } = services(c.env);
        const { version } = c.req.valid("json");
        const data = await changeStatus(c.get("actor"), c.req.param("id"), "active", version);
        return c.json({ data });
      })
  );
}
