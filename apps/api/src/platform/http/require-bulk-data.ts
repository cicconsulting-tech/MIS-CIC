import { createMiddleware } from "hono/factory";
import { ForbiddenError } from "../../kernel/app-error";
import type { HttpEnv } from "./http-env";

/** EOR: operasi massal hanya terbuka di lingkungan uji yang dikenal. */
export const requireBulkData = (subject: string) =>
  createMiddleware<HttpEnv>(async (c, next) => {
    const environment = c.env.APP_ENV;
    if (environment !== "local" && environment !== "development")
      throw new ForbiddenError(
        `Impor dan ekspor massal ${subject} tidak tersedia di lingkungan ini.`,
      );
    await next();
  });
