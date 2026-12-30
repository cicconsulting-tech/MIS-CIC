import type { Actor } from "../../../kernel/actor";
import { StaleVersionError } from "../../../kernel/app-error";
import type { ImportCheckAudit } from "../../../kernel/import-rows";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import { isUniqueViolation } from "../../../platform/database/sql-helpers";
import type {
  ExistingOption,
  OptionImportStore,
  WantedOption,
} from "../application/import-options";
import type { NewOption } from "../application/ports";
import type { D1OptionRepository } from "./d1-option-repository";

/** Untuk catatan yang menyangkut satu permintaan impor, bukan satu pilihan. */
const ENTITY = "master-option-import";

export class D1OptionImportStore implements OptionImportStore {
  constructor(
    private readonly db: D1Database,
    private readonly options: D1OptionRepository,
  ) {}

  /** Nama ikut dicari, karena pilihan yang pernah diganti namanya tetap memakai kode lamanya. */
  async findTaken(wanted: readonly WantedOption[]): Promise<ExistingOption[]> {
    const { results } = await this.db
      .prepare(
        `SELECT DISTINCT o.set_key AS "set", o.code, o.label, o.is_active
         FROM json_each(?) w JOIN master_options o ON o.set_key = json_extract(w.value, '$.set')
           AND (o.code = json_extract(w.value, '$.code')
             OR o.label = json_extract(w.value, '$.label') COLLATE NOCASE)
         LIMIT 100`,
      )
      .bind(JSON.stringify(wanted))
      .all<Omit<ExistingOption, "isActive"> & { is_active: number }>();
    return results.map(({ is_active, ...row }) => ({ ...row, isActive: is_active === 1 }));
  }

  async recordCheck(check: ImportCheckAudit, actor: Actor, at: number): Promise<void> {
    await auditLog(this.db, {
      actor,
      action: "master-option.import-checked",
      entityType: ENTITY,
      entityId: null,
      metadata: check,
      at,
    }).run();
  }

  async createMany(entries: readonly NewOption[], actor: Actor, at: number): Promise<string[]> {
    const work = new D1UnitOfWork(this.db);
    for (const option of entries) this.options.addInsert(work, option, actor);
    work.add(
      auditLog(this.db, {
        actor,
        action: "master-option.imported",
        entityType: ENTITY,
        entityId: null,
        metadata: { created: entries.length },
        at,
      }),
    );
    try {
      await work.commit();
    } catch (error) {
      if (isUniqueViolation(error)) throw new StaleVersionError({ cause: error });
      throw error;
    }
    return entries.map(({ code }) => code);
  }
}
