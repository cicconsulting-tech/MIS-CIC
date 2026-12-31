import { env } from "cloudflare:workers";
import {
  type ClientImportResult,
  type ClientImportRow,
  clientImportResponseSchema,
  EXPECTED_ACTOR_HEADER,
  IMPORT_CHUNK,
} from "@cic/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import type { Actor } from "../src/kernel/actor";
import { StaleVersionError } from "../src/kernel/app-error";
import { createImportClients } from "../src/modules/clients/application/import-clients";
import { D1ClientImportStore } from "../src/modules/clients/infrastructure/d1-client-import-store";
import { D1ClientWriter } from "../src/modules/clients/infrastructure/d1-client-writer";
import {
  basic,
  count,
  created,
  FULL,
  prepareClients,
  type Role,
  read,
  request,
  rowOf,
  updated,
} from "./client-api";

let phone = 0;
const nextPhone = () => {
  phone += 1;
  return `+6299${String(phone).padStart(8, "0")}`;
};
const row = (changes: Partial<ClientImportRow> = {}): ClientImportRow => ({
  businessName: "Usaha Impor",
  ownerName: "Pemilik Impor",
  ownerPhoneE164: nextPhone(),
  ownerPosition: null,
  sectorCode: null,
  ownershipCode: null,
  legalFormCode: null,
  businessAgeCode: null,
  cityCode: null,
  employeeCount: null,
  branchCount: null,
  sourceCode: null,
  originStage: null,
  allowSamePhone: false,
  ...changes,
});
const post = (rows: unknown[], { role = "operations" as Role | null, dryRun = false } = {}) =>
  request(role, "POST", "/clients/import", { dryRun, rows });
const send = async (rows: unknown[], options?: Parameters<typeof post>[1]) => {
  const response = await post(rows, options);
  expect(response.status, await response.clone().text()).toBe(200);
  return clientImportResponseSchema.parse(await response.json()).data as ClientImportResult[];
};
const statuses = (results: ClientImportResult[]) => results.map(({ status }) => status);
const fields = (result: ClientImportResult | undefined) => result?.issues.map(({ field }) => field);
const clientId = (code: string | null | undefined) =>
  env.DB.prepare("SELECT id FROM clients WHERE code = ?").bind(code).first<string>("id");
const audits = async (action: string) =>
  (
    await env.DB.prepare(
      "SELECT metadata_json AS json FROM audit_logs WHERE action = ? ORDER BY id",
    )
      .bind(action)
      .all<{ json: string }>()
  ).results.map(({ json }) => JSON.parse(json));

beforeEach(prepareClients);

describe("impor klien", () => {
  it("menyimpan klien di Lead masuk, sama seperti formulir, dengan kode yang kembali", async () => {
    const [result] = await send([
      row({
        ownerPosition: "Direktur",
        sectorCode: "bidang",
        legalFormCode: "cv",
        cityCode: "3201",
        employeeCount: 12,
        branchCount: 0,
        sourceCode: "event",
        originStage: "lead_in",
      }),
    ]);
    expect(result).toMatchObject({
      status: "imported",
      code: expect.stringMatching(/^CIC-C-\d{4}/),
    });
    const id = await clientId(result?.code);
    const detail = await read("operations", id ?? "");
    expect(detail.groups.identity).toMatchObject({ ownerPosition: "Direktur" });
    expect(detail.groups.business).toMatchObject({ employeeCount: 12, branchCount: 0 });
    expect(
      await env.DB.prepare(
        `SELECT c.crm_stage_id AS stage, c.created_by AS by, c.sector_option_id AS sector,
           c.legal_form_option_id AS legal, c.intake_source_id AS source,
           (SELECT COUNT(*) FROM client_stage_history WHERE client_id = c.id) AS history
         FROM clients c WHERE c.id = ?`,
      )
        .bind(id)
        .first(),
    ).toEqual({
      stage: "stage-lead-in",
      by: "operations",
      sector: FULL.sectorOptionId,
      legal: FULL.legalFormOptionId,
      source: FULL.intakeSourceId,
      history: 1,
    });
  });

  it("pemeriksaan tidak menyimpan apa pun, dan catatannya hanya jumlah", async () => {
    const before = await count();
    const rows = [row({ businessName: "Rahasia Dagang" }), row({ sectorCode: "tidak-ada" })];
    expect(statuses(await send(rows, { dryRun: true }))).toEqual(["ready", "failed"]);
    expect(await count()).toEqual(before);
    expect((await audits("client.import-checked")).at(-1)).toEqual({ rows: 2, inUse: 0 });
  });

  it("berkas yang sama aman dikirim ulang, walau datanya sudah disunting atau diarsipkan", async () => {
    const rows = [row({ businessName: "Toko Satu" }), row({ businessName: "Toko Dua" })];
    const first = await send(rows);
    expect(statuses(first)).toEqual(["imported", "imported"]);
    await env.DB.prepare("UPDATE clients SET owner_name = 'Disunting' WHERE code = ?")
      .bind(first[0]?.code)
      .run();
    await env.DB.prepare("UPDATE clients SET archived_at = 1 WHERE code = ?")
      .bind(first[1]?.code)
      .run();
    const before = await count();
    const again = await send([{ ...rows[0], businessName: "  TOKO   satu " }, rows[1]]);
    expect(again.map(({ status, code }) => [status, code])).toEqual([
      ["exists", first[0]?.code],
      ["archived", first[1]?.code],
    ]);
    expect(again[0]?.issues[0]?.message).toContain("Kemungkinan duplikat");
    expect(await count()).toEqual(before);
    expect(
      await env.DB.prepare("SELECT owner_name FROM clients WHERE code = ?")
        .bind(first[0]?.code)
        .first("owner_name"),
    ).toBe("Disunting");
  });

  it("nomor WA yang dipakai usaha lain butuh persetujuan per baris", async () => {
    const existing = await created("operations", basic({ businessName: "Usaha Lama" }));
    const { ownerPhoneE164 } = (await env.DB.prepare(
      "SELECT owner_phone_e164 AS ownerPhoneE164 FROM clients WHERE id = ?",
    )
      .bind(existing.id)
      .first<{ ownerPhoneE164: string }>()) ?? { ownerPhoneE164: "" };
    const other = row({ businessName: "Usaha Kedua", ownerPhoneE164 });
    const [refused] = await send([other]);
    expect(refused?.status).toBe("failed");
    expect(refused?.issues[0]?.message).toContain(existing.code);
    expect(statuses(await send([{ ...other, allowSamePhone: true }]))).toEqual(["imported"]);
    expect(statuses(await send([{ ...other, allowSamePhone: true }]))).toEqual(["exists"]);
  });

  it("pengulangan di dalam satu berkas ditolak, dan menahan seluruh potongan", async () => {
    const before = await count();
    const one = row({ businessName: "Kembar" });
    const results = await send([
      one,
      { ...one, businessName: "KEMBAR" },
      { ...one, businessName: "Beda" },
      row(),
    ]);
    expect(statuses(results)).toEqual(["ready", "failed", "failed", "ready"]);
    expect(results.map(fields)).toEqual([[], ["businessName"], ["ownerPhoneE164"], []]);
    expect(await count()).toEqual(before);
  });

  it("klien historis di tahap lain ditolak dengan penjelasan, tanpa mengubah tahapnya", async () => {
    const results = await send([row({ originStage: "engagement" }), row({ originStage: "lost" })]);
    expect(statuses(results)).toEqual(["failed", "failed"]);
    expect(results.map(fields)).toEqual([["originStage"], ["originStage"]]);
  });

  it("kode yang tidak dikenal, nonaktif, atau milik kelompok lain disebut di kolomnya", async () => {
    await env.DB.prepare(
      `INSERT INTO master_options (id, set_key, code, label, is_active, created_at, updated_at)
       VALUES ('bidang-mati', 'business_sector', 'bidang-mati', 'Bidang mati', 0, 0, 0)`,
    ).run();
    const [result] = await send([
      row({
        sectorCode: "bidang-mati",
        ownershipCode: "cv",
        cityCode: "9999",
        sourceCode: "tidak-ada",
      }),
    ]);
    expect(fields(result)?.sort()).toEqual([
      "cityCode",
      "ownershipCode",
      "sectorCode",
      "sourceCode",
    ]);
  });

  /** `rival` selesai tepat di antara pemeriksaan dan penyimpanan impor ini. */
  async function raceWith(mine: ClientImportRow[], rival: () => Promise<unknown>) {
    const actor: Actor = {
      userId: "operations",
      name: "Operasional",
      permissions: new Map(
        ["clients.read", "clients.manage", "clients.export", "clients.identity.read"].map(
          (name) => [name as "clients.read", "all"],
        ),
      ),
    };
    const store = new D1ClientImportStore(env.DB, new D1ClientWriter(env.DB));
    const save = store.createMany.bind(store);
    vi.spyOn(store, "createMany").mockImplementationOnce(async (...input) => {
      await rival();
      return save(...input);
    });
    const run = createImportClients({ store, newId: () => crypto.randomUUID(), now: () => 1 });
    const before = Number((await count())?.clients);
    const outcome = await run(actor, { dryRun: false, rows: mine }).then(
      statuses,
      (error) => error,
    );
    return { outcome, added: Number((await count())?.clients) - before };
  }
  const race = (mine: ClientImportRow[], theirs: ClientImportRow[]) =>
    raceWith(mine, async () => {
      expect(new Set(statuses(await send(theirs, { role: "super-admin" })))).toEqual(
        new Set(["imported"]),
      );
    });

  it("dua orang mengimpor berkas yang sama bersamaan tidak menghasilkan klien ganda", async () => {
    const rows = [row({ businessName: "Berebut" }), row({ allowSamePhone: true })];
    expect(await race(rows, rows)).toEqual({ outcome: ["exists", "exists"], added: 2 });
  });

  it.each([
    ["jumlah spasi", "Toko  Maju   Jaya"],
    ["huruf besar", "TOKO MAJU JAYA"],
    ["huruf besar beraksen", "TOKO MAJU JAYA É", "toko maju jaya é"],
  ])(
    "bersamaan, WA sama, nama hanya berbeda %s: tetap satu klien",
    async (_, theirs, mine = "Toko Maju Jaya") => {
      const ownerPhoneE164 = nextPhone();
      const make = (businessName: string) =>
        row({ businessName, ownerPhoneE164, allowSamePhone: true });
      expect(await race([make(mine)], [make(theirs)])).toEqual({ outcome: ["exists"], added: 1 });
    },
  );

  it("bersamaan, WA sama, usaha memang berbeda: ditolak dulu, lalu masuk saat dikirim ulang", async () => {
    const ownerPhoneE164 = nextPhone();
    const make = (businessName: string) =>
      row({ businessName, ownerPhoneE164, allowSamePhone: true });
    const { outcome, added } = await race([make("Usaha A")], [make("Usaha B")]);
    expect(outcome).toBeInstanceOf(StaleVersionError);
    expect(added).toBe(1);
    expect(statuses(await send([make("Usaha A")]))).toEqual(["imported"]);
  });

  describe("klien yang ada disunting lewat formulir di tengah impor", () => {
    const client = async (businessName: string, ownerPhoneE164: string) =>
      (await created("operations", basic({ businessName, ownerPhoneE164, confirmSamePhone: true })))
        .id;
    const shared = (businessName: string, ownerPhoneE164: string) =>
      row({ businessName, ownerPhoneE164, allowSamePhone: true });

    it.each([
      ["persis sama", "Toko Maju"],
      ["berbeda spasi dan huruf besar", "TOKO   maju"],
    ])("namanya menjadi nama di berkas, %s: tidak ada klien ganda", async (_, renamed) => {
      const phoneE164 = nextPhone();
      const id = await client("Nama Lama", phoneE164);
      const result = await raceWith([shared("Toko Maju", phoneE164)], () =>
        updated("super-admin", id, { businessName: renamed }),
      );
      expect(result).toEqual({ outcome: ["exists"], added: 0 });
      expect((await rowOf(id)).business_name).toBe(renamed);
    });

    it("bentrok di baris terakhir membatalkan seluruh potongan", async () => {
      const phoneE164 = nextPhone();
      const id = await client("Nama Lama", phoneE164);
      const before = await count();
      const { outcome } = await raceWith(
        [row(), shared("Usaha Lain", phoneE164), shared("Toko Maju", phoneE164)],
        () => updated("super-admin", id, { businessName: "Toko Maju" }),
      );
      expect(outcome).toEqual(["ready", "ready", "exists"]);
      expect(await count()).toEqual(before);
    });

    it("dua klien bertukar nomor WA, jumlahnya tetap: tidak ada klien ganda", async () => {
      const [phoneE164, other] = [nextPhone(), nextPhone()];
      const leaving = await client("Nama Lama", phoneE164);
      const arriving = await client("Toko Maju", other);
      const result = await raceWith([shared("Toko Maju", phoneE164)], async () => {
        await updated("super-admin", leaving, { ownerPhoneE164: nextPhone() });
        await updated("super-admin", arriving, { ownerPhoneE164: phoneE164 });
      });
      expect(result).toEqual({ outcome: ["exists"], added: 0 });
    });

    it("namanya menjadi usaha lain: ditolak dulu, lalu masuk saat dikirim ulang", async () => {
      const phoneE164 = nextPhone();
      const id = await client("Nama Lama", phoneE164);
      const mine = shared("Toko Maju", phoneE164);
      const { outcome, added } = await raceWith([mine], () =>
        updated("super-admin", id, { businessName: "Nama Baru" }),
      );
      expect(outcome).toBeInstanceOf(StaleVersionError);
      expect(added).toBe(0);
      expect(statuses(await send([mine]))).toEqual(["imported"]);
      expect(statuses(await send([mine]))).toEqual(["exists"]);
    });

    it("isian selain identitas tidak menahan impor dan tidak tertimpa", async () => {
      const phoneE164 = nextPhone();
      const id = await client("Nama Lama", phoneE164);
      const result = await raceWith([shared("Toko Maju", phoneE164)], () =>
        updated("super-admin", id, { ownerName: "Pemilik Disunting" }),
      );
      expect(result).toEqual({ outcome: ["imported"], added: 1 });
      expect(await rowOf(id)).toMatchObject({
        business_name: "Nama Lama",
        owner_name: "Pemilik Disunting",
      });
    });
  });

  it("beberapa usaha dengan WA yang sama di satu potongan tetap masuk semua", async () => {
    const ownerPhoneE164 = nextPhone();
    const rows = ["Usaha A", "Usaha B", "Usaha C"].map((businessName) =>
      row({ businessName, ownerPhoneE164, allowSamePhone: true }),
    );
    expect(statuses(await send(rows))).toEqual(["imported", "imported", "imported"]);
  });

  it("satu potongan penuh memakai sedikit panggilan D1", async () => {
    const batch = vi.spyOn(env.DB, "batch");
    const rows = Array.from({ length: IMPORT_CHUNK }, () => row());
    expect(new Set(statuses(await send(rows)))).toEqual(new Set(["imported"]));
    expect(batch.mock.calls.length).toBeLessThanOrEqual(4);
    batch.mockRestore();
    expect((await post(Array.from({ length: IMPORT_CHUNK + 1 }, () => row()))).status).toBe(400);
  });

  it.each([
    ["super-admin", 200],
    ["operations", 200],
    ["management", 403],
    ["marketing", 403],
    ["qa", 403],
    ["consultant", 403],
    [null, 401],
  ] as const)("%s mendapat %s, juga untuk pemeriksaan", async (role, status) => {
    const before = await count();
    expect((await post([row()], { role, dryRun: true })).status).toBe(status);
    expect(await count()).toEqual(before);
  });

  it("kolom di luar template ditolak", async () => {
    for (const extra of [{ code: "CIC-C-0001" }, { revenueRangeOptionId: "x" }, { stage: "lost" }])
      expect((await post([{ ...row(), ...extra }])).status).toBe(400);
  });

  it.each(["PRODUCTION", undefined, "staging"])("tertutup saat APP_ENV=%s", async (APP_ENV) => {
    const permissions = new Map([["clients.manage", "all"]] as const);
    const app = createApp({
      resolveActor: async () => ({ userId: "u", name: "Uji", permissions }),
    });
    const untouchable = new Proxy({} as D1Database, {
      get: () => {
        throw new Error("Database disentuh.");
      },
    });
    const response = await app.request(
      "/api/v1/clients/import",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Sec-Fetch-Site": "same-origin",
          [EXPECTED_ACTOR_HEADER]: "u",
        },
        body: JSON.stringify({ dryRun: true, rows: [row()] }),
      },
      { ...env, APP_ENV, DB: untouchable } as unknown as Env,
    );
    expect(response.status).toBe(403);
    expect(await response.text()).toContain("massal klien");
  });
});
