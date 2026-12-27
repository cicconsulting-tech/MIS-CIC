import type { Permission, Realm, Scope } from "@cic/contracts";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { SessionActor } from "../../kernel/actor";
import { ForbiddenError, UnauthenticatedError } from "../../kernel/app-error";
import type { HttpEnv } from "./http-env";

const sharedRoutes = new Set([
  "GET /api/v1/me",
  "GET /api/v1/me/sessions",
  "DELETE /api/v1/me/sessions",
  "GET /api/v1/regions/provinces",
  "GET /api/v1/regions/cities",
]);

/** Route baru tetap internal sampai cakupannya ditetapkan. */
function routeRealm(method: string, path: string): Realm | null {
  if (sharedRoutes.has(`${method} ${path}`)) return null;
  if (method === "DELETE" && /^\/api\/v1\/me\/sessions\/[^/]+$/.test(path)) return null;
  return path === "/api/v1/portal" || path.startsWith("/api/v1/portal/") ? "member" : "internal";
}

export type ActorResolver = (c: Context<HttpEnv>) => Promise<SessionActor | null>;

/** Dipasang untuk semua route di `/api/v1` kecuali yang publik. Lihat app.ts. */
export function authenticate(resolveActor: ActorResolver) {
  return createMiddleware<HttpEnv>(async (c, next) => {
    const actor = await resolveActor(c);
    if (!actor) throw new UnauthenticatedError("Silakan masuk terlebih dahulu.");
    const expected = routeRealm(c.req.method, c.req.path);
    if (expected !== null && actor.realm !== expected) {
      throw new ForbiddenError("Gunakan pintu masuk yang sesuai dengan akun Anda.");
    }
    c.set("actor", actor);
    await next();
  });
}

/** Akses per data diperiksa di use case setelah izin tingkat modul. */
export function requires(permission: Permission) {
  return createMiddleware<HttpEnv>(async (c, next) => {
    if (!c.get("actor").permissions.has(permission)) {
      throw new ForbiddenError("Anda tidak punya izin untuk membuka atau mengubah data ini.");
    }
    await next();
  });
}

/** Cukup salah satu izin dengan cakupan yang disebut. */
export function requiresAny(scope: Scope, ...permissions: Permission[]) {
  return createMiddleware<HttpEnv>(async (c, next) => {
    const granted = c.get("actor").permissions;
    if (!permissions.some((permission) => granted.get(permission) === scope)) {
      throw new ForbiddenError("Anda tidak punya izin untuk membuka atau mengubah data ini.");
    }
    await next();
  });
}
