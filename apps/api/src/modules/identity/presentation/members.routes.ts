import {
  changeRegistrationPolicySchema,
  type ManualMemberInput,
  type MemberFilterOptions,
  type MemberPage,
  type MemberSearch,
  manualMemberSchema,
  memberSearchSchema,
  memberVersionSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";
import type { RegistrationServices } from "./member-registration.routes";

export type MemberServices = {
  createManual: (actor: Actor, input: ManualMemberInput) => Promise<{ id: string }>;
  searchMembers: (actor: Actor, search: MemberSearch) => Promise<MemberPage>;
  listFilterOptions: (actor: Actor) => Promise<MemberFilterOptions>;
  changeStatus: (
    actor: Actor,
    id: string,
    to: "active" | "disabled",
    version: number,
  ) => Promise<{ id: string; version: number }>;
};

export function createMemberRoutes(
  services: (env: Env) => MemberServices,
  registration: (env: Env, request: Request) => RegistrationServices,
): Hono<HttpEnv> {
  const canRead = requires("members.read");
  const canManage = requires("members.manage");
  const canManageRegistration = requires("registration.manage");
  const versioned = validate("json", memberVersionSchema);

  return (
    new Hono<HttpEnv>()
      .post("/", canManage, sameActor, validate("json", manualMemberSchema), async (c) => {
        const data = await services(c.env).createManual(c.get("actor"), c.req.valid("json"));
        return c.json({ data }, 201);
      })
      .get("/registration-policy", canManageRegistration, sameActor, async (c) => {
        const data = await registration(c.env, c.req.raw).readPolicy(c.get("actor"));
        c.header("Cache-Control", "no-store");
        return c.json({ data });
      })
      .put(
        "/registration-policy",
        canManageRegistration,
        sameActor,
        validate("json", changeRegistrationPolicySchema),
        async (c) => {
          const data = await registration(c.env, c.req.raw).changePolicy(
            c.get("actor"),
            c.req.valid("json"),
          );
          return c.json({ data });
        },
      )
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
