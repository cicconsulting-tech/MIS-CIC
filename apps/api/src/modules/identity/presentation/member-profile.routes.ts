import { updateMemberProfileSchema } from "@cic/contracts";
import { Hono } from "hono";
import { requiresAny } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";
import type { MemberProfile } from "../application/member-profile";

export function createMemberProfileRoutes(profile: (env: Env) => MemberProfile) {
  const canEdit = requiresAny("own", "portal.profile");
  return new Hono<HttpEnv>()
    .get("/profile", canEdit, sameActor, async (c) =>
      c.json({ data: await profile(c.env).read(c.get("actor").userId) }),
    )
    .patch("/profile", canEdit, sameActor, validate("json", updateMemberProfileSchema), async (c) =>
      c.json({ data: await profile(c.env).update(c.get("actor"), c.req.valid("json")) }),
    );
}
