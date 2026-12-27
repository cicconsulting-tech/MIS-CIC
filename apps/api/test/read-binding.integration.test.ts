import { env } from "cloudflare:workers";
import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { beforeEach, describe, expect, it } from "vitest";
import { basic, created, errorOf, prepareClients, type Role, request } from "./client-api";

/**
 * TD-26, dengan sesi dan peran sungguhan. Operasional membuka layar, lalu Super Admin masuk di tab
 * lain. Yang masuk punya semua izin, jadi satu-satunya yang menahan adalah ikatan pada pembukanya.
 * Bahwa setiap route baru ikut terikat diperiksa `access.integration.test.ts`.
 */
beforeEach(prepareClients);

/** `status`: jawaban bagi pembuka yang sah. */
const READS: [path: string, status: number, session?: Role][] = [
  ["/crm/board", 200],
  ["/crm/board/columns/new?limit=5", 200],
  ["/crm/settings", 200],
  ["/clients/:klien", 200],
  ["/clients/:klien/stages", 200],
  ["/clients/:klien/followups", 200],
  ["/clients/filter-options", 200],
  ["/clients/form-options", 200],
  ["/consultants", 200],
  ["/consultants/tidak-ada", 404],
  ["/consultants/linkable-users", 200],
  ["/consultants/filter-options", 200],
  ["/consultants/form-options", 200],
  ["/me/consultant-profile", 200, "consultant"],
  ["/me/sessions", 200],
  ["/admin/users", 200],
  ["/admin/roles", 200],
  ["/admin/options?set=expertise", 200],
  ["/admin/audit-logs", 200],
];

describe.each(READS)("GET %s", (template, status, session = "super-admin") => {
  const open = async (headers?: Record<string, string>, role: Role | null = session) => {
    const { id } = await created("operations", basic({ businessName: "Usaha Rahasia" }));
    return request(role, "GET", template.replace(":klien", id), undefined, headers);
  };

  it("melayani pengguna yang membuka layarnya", async () => {
    const response = await open();
    expect(response.status, await response.clone().text()).toBe(status);
  });

  it.each([
    ["pengguna lain", "operations"],
    ["dua pengguna", `operations, ${session}`],
    ["penanda kosong", ""],
  ])("menolak %s tanpa memuat data", async (_, opener) => {
    const response = await open({ [EXPECTED_ACTOR_HEADER]: opener });
    expect(response.status).toBe(409);
    expect(await response.clone().text()).not.toMatch(/Rahasia|contoh\.test|"data"/);
    expect(await errorOf(response)).toMatchObject({ code: "ACTOR_MISMATCH" });
  });

  it("penanda bukan bukti masuk: tanpa sesi 401", async () => {
    expect((await open({ [EXPECTED_ACTOR_HEADER]: session }, null)).status).toBe(401);
  });
});

it("tab versi lama diminta memuat ulang, dan pesannya bukan pergantian akun", async () => {
  const { createApp } = await import("../src/app");
  const response = await createApp().request(
    "/api/v1/crm/board",
    { headers: { Cookie: "__Host-cic_session=sesi-qa" } },
    env,
  );
  expect(response.status).toBe(409);
  expect(await errorOf(response)).toMatchObject({
    code: "CONFLICT",
    message: expect.stringContaining("Muat ulang halaman"),
  });
});
