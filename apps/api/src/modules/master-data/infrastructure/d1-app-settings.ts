import { and, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import type { Actor } from "../../../kernel/actor";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import { appSettings } from "./master-data.schema";

type SettingChange = {
  value: unknown;
  version: number;
  at: number;
  audit: { action: string; metadata: Record<string, unknown> };
};

/**
 * Satu baris konfigurasi di `app_settings`. Isinya diperiksa modul pemakainya. Barisnya dibuat
 * migration, jadi di sini hanya dibaca dan diubah.
 */
export class D1AppSettings {
  readonly #orm;

  constructor(
    private readonly db: D1Database,
    private readonly key: string,
  ) {
    this.#orm = drizzle(db);
  }

  async readValue(): Promise<unknown> {
    const json = await this.db
      .prepare("SELECT value_json FROM app_settings WHERE key = ?")
      .bind(this.key)
      .first<string>("value_json");
    return json === null ? null : JSON.parse(json);
  }

  async read(): Promise<{
    value: unknown;
    version: number;
    updatedAt: number;
    updatedByName: string | null;
  }> {
    const row = await this.db
      .prepare(
        `SELECT s.value_json, s.version, s.updated_at, u.full_name
         FROM app_settings s LEFT JOIN users u ON u.id = s.updated_by WHERE s.key = ?`,
      )
      .bind(this.key)
      .first<{
        value_json: string;
        version: number;
        updated_at: number;
        full_name: string | null;
      }>();
    if (!row) throw new Error(`app_settings ${this.key} is missing`);
    return {
      value: JSON.parse(row.value_json),
      version: row.version,
      updatedAt: row.updated_at,
      updatedByName: row.full_name,
    };
  }

  async update({ value, version, at, audit }: SettingChange, actor: Actor): Promise<void> {
    await new D1UnitOfWork(this.db)
      .addVersioned(
        this.#orm
          .update(appSettings)
          .set({
            valueJson: JSON.stringify(value),
            version: version + 1,
            updatedBy: actor.userId,
            updatedAt: at,
          })
          .where(and(eq(appSettings.key, this.key), eq(appSettings.version, version))),
      )
      .add(
        auditLog(this.db, {
          actor,
          action: audit.action,
          entityType: this.key,
          entityId: null,
          metadata: audit.metadata,
          at,
        }),
      )
      .commit();
  }
}
