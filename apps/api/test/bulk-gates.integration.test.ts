import { env } from "cloudflare:workers";
import {
  BULK_OPEN_IN,
  type BulkOpening,
  type BulkOperation,
  EXPECTED_ACTOR_HEADER,
  isBulkOpen,
  permissionSchema,
} from "@cic/contracts";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { handleError } from "../src/platform/http/error-handler";
import type { HttpEnv } from "../src/platform/http/http-env";
import { requireBulkData } from "../src/platform/http/require-bulk-data";

/** Daftar tertutup. Route massal baru gagal di sini sampai gerbangnya dipilih dengan sengaja. */
const ROUTES: Record<string, BulkOperation> = {
  "POST /api/v1/admin/options/import": "import",
  "POST /api/v1/admin/users/import": "import",
  "POST /api/v1/clients/import": "import",
  "POST /api/v1/consultants/export": "export",
  "POST /api/v1/consultants/import": "import",
  "POST /api/v1/members/import": "import",
};
const permissions = new Map(permissionSchema.options.map((name) => [name, "all"] as const));
const app = createApp({
  resolveActor: async () => ({ userId: "u", name: "Semua izin", permissions }),
});
const untouchable = new Proxy({} as D1Database, {
  get: (_, name) => {
    throw new Error(`D1 disentuh lewat ${String(name)}`);
  },
});
const call = (route: string, APP_ENV: string | undefined, body: unknown = {}) => {
  const [method = "", path = ""] = route.split(" ");
  return app.request(
    path,
    {
      method,
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        [EXPECTED_ACTOR_HEADER]: "u",
      },
      body: JSON.stringify(body),
    },
    { ...env, APP_ENV, DB: untouchable } as unknown as Env,
  );
};

describe("gerbang impor dan ekspor massal", () => {
  it("semua route massal terdaftar", () => {
    const found = app.routes
      .filter(
        ({ method, path }) => method !== "ALL" && /import|export|bulk|impor|ekspor/i.test(path),
      )
      .map(({ method, path }) => `${method} ${path}`);
    expect([...new Set(found)].sort()).toEqual(Object.keys(ROUTES).sort());
  });

  it.each(Object.entries(ROUTES))(
    "%s memakai gerbang %s, tertutup sebelum isian dan database dibaca",
    async (route, operation) => {
      const name = operation === "import" ? "Impor massal" : "Ekspor massal";
      const closed = ["production", "PRODUCTION", "staging", "", undefined];
      if (operation === "export") closed.push("development");
      for (const environment of closed)
        for (const body of [{}, { dryRun: true, rows: [] }, { cursor: "x" }]) {
          const response = await call(route, environment, body);
          expect(response.status).toBe(403);
          expect(await response.text()).toContain(name);
        }
    },
  );

  it.each(Object.keys(ROUTES))(
    "%s tidak bisa dicapai lewat variasi alamat atau metode",
    async (route) => {
      const [, path = ""] = route.split(" ");
      for (const variant of [
        `POST ${path}/`,
        `POST /${path}`,
        `POST ${path.toUpperCase()}`,
        `PUT ${path}`,
        `PATCH ${path}`,
      ]) {
        // Ditolak sebelum database dibaca. 500 berarti D1 sempat disentuh.
        const { status } = await call(variant, "production");
        expect(status, variant).toBeGreaterThanOrEqual(400);
        expect(status, variant).toBeLessThan(500);
      }
    },
  );

  it("development hanya membuka impor", () => {
    expect(isBulkOpen("import", "development")).toBe(true);
    expect(isBulkOpen("export", "development")).toBe(false);
  });

  it("keduanya tertutup di production", () => {
    for (const operation of ["import", "export"] as const) {
      expect(BULK_OPEN_IN[operation]).not.toContain("production");
      expect(isBulkOpen(operation, "production")).toBe(false);
    }
  });

  it.each([
    ["import", "export"],
    ["export", "import"],
  ] as const)("membuka %s di production tidak membuka %s", async (opened, closed) => {
    const openIn: BulkOpening = { ...BULK_OPEN_IN, [opened]: ["production"] };
    const probe = new Hono<HttpEnv>()
      .post("/import", requireBulkData("import", "uji", openIn), (c) => c.text("terbuka"))
      .post("/export", requireBulkData("export", "uji", openIn), (c) => c.text("terbuka"));
    probe.onError(handleError);
    const bindings = { ...env, APP_ENV: "production" } as unknown as Env;
    const post = (path: string) => probe.request(path, { method: "POST" }, bindings);
    expect((await post(`/${opened}`)).status).toBe(200);
    expect((await post(`/${closed}`)).status).toBe(403);
  });
});
