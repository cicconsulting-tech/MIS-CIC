import {
  type MemberDirectoryPage,
  type MemberDirectorySearch,
  memberDirectorySearchSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import type { Actor } from "../../../kernel/actor";
import { requires } from "../../../platform/http/authenticate";
import type { HttpEnv } from "../../../platform/http/http-env";
import { sameActor } from "../../../platform/http/same-actor";
import { validate } from "../../../platform/http/validate";

type Search = (actor: Actor, search: MemberDirectorySearch) => Promise<MemberDirectoryPage>;

export function createMemberDirectoryRoutes(search: (env: Env) => Search): Hono<HttpEnv> {
  return (
    new Hono<HttpEnv>()
      // Membaca, tetapi lewat POST: nama dan nomor yang dicari tidak boleh ada di alamat.
      .post(
        "/search",
        requires("members.read"),
        sameActor,
        validate("json", memberDirectorySearchSchema),
        async (c) => c.json(await search(c.env)(c.get("actor"), c.req.valid("json"))),
      )
  );
}
