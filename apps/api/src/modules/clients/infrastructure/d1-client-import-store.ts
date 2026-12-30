import type { ClientImportRow } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import type { ImportCheckAudit } from "../../../kernel/import-rows";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import {
  type ClientImportReferences,
  IMPORT_OPTION_KEYS,
  IMPORT_OPTIONS,
} from "../application/client-import-check";
import type { ClientImportEntry, ClientImportStore } from "../application/import-clients";
import { OPTION_SETS } from "../domain/selection";
import type { D1ClientWriter } from "./d1-client-writer";

/** Untuk catatan yang menyangkut satu permintaan impor, bukan satu klien. */
const ENTITY = "client-import";
const list = (values: Iterable<string | null>) =>
  JSON.stringify([...new Set(values)].filter((value) => value !== null));

/**
 * Nomor WA klien sengaja tidak unik, jadi database tidak menolak klien ganda. Batch hanya berjalan bila
 * klien dengan nomor itu masih persis yang diperiksa: ID dan nama usahanya sama, tanpa yang datang atau
 * pergi. Jumlah saja tidak cukup, karena nama bisa disunting dan klien bisa bertukar nomor. Namanya
 * dibandingkan apa adanya; hanya `sameName` yang memutuskan apakah dua nama dianggap sama, saat
 * pemeriksaan diulang sesudah syarat ini gagal.
 */
const UNCHANGED = `(SELECT COUNT(*) FROM clients known WHERE known.owner_phone_e164 = ?) = json_array_length(?)
  AND NOT EXISTS (
    SELECT 1 FROM json_each(?) seen WHERE NOT EXISTS (
      SELECT 1 FROM clients known
      WHERE known.id = json_extract(seen.value, '$.id') AND known.owner_phone_e164 = ?
        AND known.business_name = json_extract(seen.value, '$.businessName')))`;

export class D1ClientImportStore implements ClientImportStore {
  constructor(
    private readonly db: D1Database,
    private readonly clients: D1ClientWriter,
  ) {}

  /** Empat pencarian lewat index, masing-masing satu parameter berapa pun jumlah barisnya. */
  async loadImportReferences(rows: readonly ClientImportRow[]): Promise<ClientImportReferences> {
    const sets = IMPORT_OPTION_KEYS.map((key) => OPTION_SETS[IMPORT_OPTIONS[key]]);
    const [options, sources, cities, clients] = await this.db.batch<Record<string, unknown>>([
      this.db
        .prepare(
          `SELECT id, set_key || ':' || code AS lookup, is_active FROM master_options
           WHERE set_key IN (SELECT value FROM json_each(?))
             AND code IN (SELECT value FROM json_each(?)) LIMIT 200`,
        )
        .bind(list(sets), list(rows.flatMap((row) => IMPORT_OPTION_KEYS.map((key) => row[key])))),
      this.db
        .prepare(
          `SELECT id, code AS lookup, is_active FROM intake_sources
           WHERE code IN (SELECT value FROM json_each(?)) LIMIT 50`,
        )
        .bind(list(rows.map((row) => row.sourceCode))),
      this.db
        .prepare("SELECT code FROM cities WHERE code IN (SELECT value FROM json_each(?)) LIMIT 50")
        .bind(list(rows.map((row) => row.cityCode))),
      this.db
        .prepare(
          `SELECT id, owner_phone_e164, code, business_name, archived_at IS NOT NULL AS archived
           FROM clients WHERE owner_phone_e164 IN (SELECT value FROM json_each(?))
           ORDER BY archived_at IS NOT NULL, created_at, id LIMIT 500`,
        )
        .bind(list(rows.map((row) => row.ownerPhoneE164))),
    ]);
    const lookup = (result: D1Result<Record<string, unknown>> | undefined) =>
      new Map(
        (result?.results ?? []).map((row) => [
          String(row.lookup),
          { id: String(row.id), isActive: row.is_active === 1 },
        ]),
      );
    return {
      options: lookup(options),
      sources: lookup(sources),
      cities: new Set((cities?.results ?? []).map((row) => String(row.code))),
      samePhone: (clients?.results ?? []).map((row) => ({
        id: String(row.id),
        phoneE164: String(row.owner_phone_e164),
        code: String(row.code),
        businessName: String(row.business_name),
        isArchived: row.archived === 1,
      })),
    };
  }

  async recordCheck(check: ImportCheckAudit, actor: Actor, at: number): Promise<void> {
    await auditLog(this.db, {
      actor,
      action: "client.import-checked",
      entityType: ENTITY,
      entityId: null,
      metadata: check,
      at,
    }).run();
  }

  async createMany(
    entries: readonly ClientImportEntry[],
    actor: Actor,
    at: number,
  ): Promise<string[]> {
    const work = new D1UnitOfWork(this.db);
    for (const { filled, samePhoneBefore, ...input } of entries) {
      const phone = input.client.ownerPhoneE164;
      const seen = JSON.stringify(samePhoneBefore);
      this.clients.addCreate(work, input, filled, actor, {
        sql: UNCHANGED,
        args: [phone, seen, seen, phone],
      });
    }
    work.add(
      auditLog(this.db, {
        actor,
        action: "client.imported",
        entityType: ENTITY,
        entityId: null,
        metadata: { created: entries.length },
        at,
      }),
    );
    await work.commit();
    const { results } = await this.db
      .prepare(
        "SELECT id, code FROM clients WHERE id IN (SELECT value FROM json_each(?)) LIMIT 100",
      )
      .bind(list(entries.map(({ client }) => client.id)))
      .all<{ id: string; code: string }>();
    const byId = new Map(results.map((row) => [row.id, row.code]));
    return entries.map(({ client }) => byId.get(client.id) ?? "");
  }
}
