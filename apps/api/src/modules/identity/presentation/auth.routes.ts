import {
  type LoginOptions,
  localLoginSchema,
  loginStartQuerySchema,
  type MemberDoorFailure,
  type Realm,
  realmSchema,
} from "@cic/contracts";
import { type Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import { NotFoundError } from "../../../kernel/app-error";
import type { HttpEnv } from "../../../platform/http/http-env";
import { validate } from "../../../platform/http/validate";
import { errorCategory } from "../../../platform/logging/error-category";
import { log } from "../../../platform/logging/logger";
import type { GoogleLogin, GoogleProfile, LoginChallenge } from "../application/ports";
import type { LoginResult } from "../application/sessions";
import { hashToken, randomToken } from "../application/tokens";
import {
  clearMemberProof,
  type RegistrationServices,
  writeMemberProof,
} from "./member-registration.routes";
import { clearSessionToken, readSessionToken, writeSessionToken } from "./session-cookie";

export type AuthServices = {
  /** Null bila kredensial Google belum diisi di lingkungan ini. */
  google: GoogleLogin | null;
  loginWithGoogle: (profile: GoogleProfile, realm: Realm) => Promise<LoginResult>;
  /** Null di luar komputer lokal. */
  local: {
    listUsers: (realm: Realm) => Promise<LoginOptions["localUsers"]>;
    login: (userId: string, realm: Realm) => Promise<string>;
  } | null;
  logout: (token: string) => Promise<void>;
};

const CHALLENGE_COOKIE = "cic_oauth";
const CHALLENGE_SECONDS = 10 * 60;

const redirectUri = (c: Context) => new URL("/auth/google/callback", c.req.url).toString();
const home = (door: Realm) => (door === "member" ? "/portal" : "/app");
const failed = (c: Context, reason: MemberDoorFailure, door: Realm = "internal") =>
  c.redirect(`${home(door)}/masuk?gagal=${reason}`);

/** Cookie `__Host-` tidak bisa ditimpa subdomain lain, dan hanya dipakai satu kali. */
const verifierFor = (door: Realm, seed: string) => hashToken(`cic:oauth:${door}:${seed}`);

async function takeChallenge(c: Context): Promise<(LoginChallenge & { door: Realm }) | null> {
  const [state, nonce, seed, storedDoor, extra] = (
    getCookie(c, CHALLENGE_COOKIE, "host") ?? ""
  ).split(".");
  deleteCookie(c, CHALLENGE_COOKIE, { prefix: "host", secure: true, path: "/" });
  const door = realmSchema.safeParse(storedDoor);
  if (!state || !nonce || !seed || extra !== undefined || !door.success) return null;
  return { state, nonce, codeVerifier: await verifierFor(door.data, seed), door: door.data };
}

/** Semua route di file ini publik, karena dipakai sebelum login. */
export function createAuthRoutes(
  services: (env: Env, request: Request) => AuthServices,
  registration?: (env: Env, request: Request) => RegistrationServices,
): Hono<HttpEnv> {
  const authServices = (c: Context<HttpEnv>) => services(c.env, c.req.raw);
  const hidden = () => new NotFoundError("Alamat yang diminta tidak ditemukan.");
  /** Di luar komputer lokal, isinya tidak pernah dibaca: route ini terbuka tanpa login. */
  const localOnly = createMiddleware<HttpEnv>(async (c, next) => {
    if (!authServices(c).local) throw hidden();
    await next();
  });

  return new Hono<HttpEnv>()
    .get("/options", validate("query", loginStartQuerySchema), async (c) => {
      const { door } = c.req.valid("query");
      const { google, local } = authServices(c);
      const data: LoginOptions = {
        google: google !== null,
        localUsers: local ? await local.listUsers(door) : [],
      };
      return c.json({ data });
    })
    .get("/google/start", validate("query", loginStartQuerySchema), async (c) => {
      const { door } = c.req.valid("query");
      const { google } = authServices(c);
      if (!google) return failed(c, "belum-disiapkan", door);
      const seed = randomToken();
      const challenge = {
        state: randomToken(),
        nonce: randomToken(),
        codeVerifier: await verifierFor(door, seed),
      };
      setCookie(c, CHALLENGE_COOKIE, [challenge.state, challenge.nonce, seed, door].join("."), {
        prefix: "host",
        httpOnly: true,
        secure: true,
        sameSite: "Lax",
        path: "/",
        maxAge: CHALLENGE_SECONDS,
      });
      return c.redirect(await google.authorizationUrl(challenge, redirectUri(c)));
    })
    .get("/google/callback", async (c) => {
      const { google, loginWithGoogle } = authServices(c);
      const challenge = await takeChallenge(c);
      const code = c.req.query("code");
      const door = challenge?.door ?? "internal";
      // Callback Google tidak membawa parameter pintu. Tolak bila disisipkan.
      if (c.req.query("door") !== undefined) return failed(c, "gangguan", door);
      if (!google) return failed(c, "belum-disiapkan", door);
      if (c.req.query("error")) return failed(c, "dibatalkan", door);
      if (!code || !challenge || c.req.query("state") !== challenge.state) {
        return failed(c, "gangguan", door);
      }

      let profile: GoogleProfile;
      try {
        profile = await google.fetchProfile(code, challenge, redirectUri(c));
      } catch (error) {
        const cause = error instanceof Error && error.cause instanceof Error ? error.cause : error;
        log("error", "auth.google_failed", {
          requestId: c.get("requestId"),
          category: errorCategory(cause),
        });
        return failed(c, "gangguan", door);
      }
      const result = await loginWithGoogle(profile, door);
      if (!result.ok) {
        const activation = result.reason === "akun-nonaktif";
        if (
          door === "member" &&
          registration &&
          (activation || result.reason === "pendaftaran-ditutup")
        ) {
          const onboarding = registration(c.env, c.req.raw);
          // Alasannya hanya untuk ditampilkan; boleh tidaknya mendaftar punya penentunya sendiri.
          const outcome = activation
            ? await onboarding.begin(profile, "activate")
            : result.mayRegister
              ? await onboarding.begin(profile)
              : await onboarding.refuse(profile);
          if ("reason" in outcome) {
            clearMemberProof(c);
            return failed(c, activation ? result.reason : outcome.reason, door);
          }
          writeMemberProof(c, outcome.token);
          return c.redirect("/portal/masuk?lanjut=daftar");
        }
        return failed(c, result.reason, door);
      }
      writeSessionToken(c, result.token);
      clearMemberProof(c);
      return c.redirect(home(door));
    })
    .post(
      "/local",
      localOnly,
      validate("query", loginStartQuerySchema),
      validate("json", localLoginSchema),
      async (c) => {
        const { door } = c.req.valid("query");
        const { local } = authServices(c);
        const { userId } = c.req.valid("json");
        const known = await local?.listUsers(door);
        if (!local || !known?.some((user) => user.id === userId)) {
          throw hidden();
        }
        writeSessionToken(c, await local.login(userId, door));
        clearMemberProof(c);
        return c.body(null, 204);
      },
    )
    .post("/logout", async (c) => {
      const token = readSessionToken(c);
      if (token) await authServices(c).logout(token);
      clearMemberProof(c);
      clearSessionToken(c);
      return c.body(null, 204);
    });
}
