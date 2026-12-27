import { publicRegistrationQuerySchema, registerMemberSchema } from "@cic/contracts";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import type { HttpEnv } from "../../../platform/http/http-env";
import { validate } from "../../../platform/http/validate";
import {
  type createMemberRegistration,
  ONBOARDING_SECONDS,
} from "../application/member-registration";
import { writeSessionToken } from "./session-cookie";

export type RegistrationServices = ReturnType<typeof createMemberRegistration>;
type RegistrationEnv = HttpEnv & {
  Variables: HttpEnv["Variables"] & {
    submitMember: Awaited<ReturnType<RegistrationServices["prepare"]>>;
  };
};

const cookie = "cic_member_onboarding";
const options = {
  prefix: "host",
  path: "/",
  secure: true,
  httpOnly: true,
  sameSite: "Lax",
} as const;

const readProof = (c: Context) => getCookie(c, cookie, "host");
export const clearMemberProof = (c: Context) => deleteCookie(c, cookie, options);
export const writeMemberProof = (c: Context, token: string) =>
  setCookie(c, cookie, token, { ...options, maxAge: ONBOARDING_SECONDS });

export function createRegistrationRoutes(
  services: (env: Env, request: Request) => RegistrationServices,
) {
  return new Hono<RegistrationEnv>()
    .get(
      "/registration",
      (c, next) => (c.req.raw.method === "GET" ? next() : c.notFound()),
      validate("query", publicRegistrationQuerySchema),
      async (c) => {
        const result = await services(c.env, c.req.raw).form(
          readProof(c),
          c.req.valid("query").province,
          c.req.header("X-Registration-Context"),
        );
        c.header("Cache-Control", "no-store");
        if (result.context) c.header("X-Registration-Context", result.context);
        return c.json({ data: result.data });
      },
    )
    .post(
      "/members",
      async (c, next) => {
        c.set(
          "submitMember",
          await services(c.env, c.req.raw).prepare(
            readProof(c),
            c.req.header("X-Registration-Context"),
          ),
        );
        await next();
      },
      validate("json", registerMemberSchema),
      async (c) => {
        const { id, session } = await c.get("submitMember")(c.req.valid("json"));
        clearMemberProof(c);
        writeSessionToken(c, session);
        return c.json({ data: { id } }, 201);
      },
    );
}
