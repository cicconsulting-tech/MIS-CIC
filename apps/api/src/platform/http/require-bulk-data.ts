import { type BulkOpening, type BulkOperation, isBulkOpen } from "@cic/contracts";
import { createMiddleware } from "hono/factory";
import { ForbiddenError } from "../../kernel/app-error";
import type { HttpEnv } from "./http-env";

const NAMES: Record<BulkOperation, string> = { import: "Impor", export: "Ekspor" };

/** Gerbang operasi massal menurut lingkungan. Izin pengguna diperiksa terpisah oleh `requires`. */
export const requireBulkData = (operation: BulkOperation, subject: string, openIn?: BulkOpening) =>
  createMiddleware<HttpEnv>(async (c, next) => {
    if (!isBulkOpen(operation, c.env.APP_ENV, openIn))
      throw new ForbiddenError(
        `${NAMES[operation]} massal ${subject} tidak tersedia di lingkungan ini.`,
      );
    await next();
  });
