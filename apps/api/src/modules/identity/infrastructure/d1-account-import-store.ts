import type { AuditAction, Realm } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { StaleVersionError } from "../../../kernel/app-error";
import type { ImportCheckAudit } from "../../../kernel/import-rows";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import type { AccountImportStore, NewImportedUser } from "../application/import-accounts";
import type { NewManualMember } from "../application/members";
import { accountConflictFields, newPendingAccount } from "./account-statements";
import { manualMemberStatements } from "./member-account-statements";

type Kind<Entry> = {
  /** Untuk catatan yang menyangkut satu permintaan impor, bukan satu akun. */
  entityType: string;
  checked: AuditAction;
  imported: AuditAction;
  /** Akun, peran, dan auditnya. */
  statements: (db: D1Database, entry: Entry, actor: Actor) => D1PreparedStatement[];
};

export const MEMBER_IMPORT: Kind<NewManualMember> = {
  entityType: "member-import",
  checked: "member.import-checked",
  imported: "member.imported",
  statements: manualMemberStatements,
};
export const USER_IMPORT: Kind<NewImportedUser> = {
  entityType: "user-import",
  checked: "user.import-checked",
  imported: "user.imported",
  statements: (db, { roleIds, at, ...account }, actor) =>
    newPendingAccount(db, { ...account, phoneE164: null }, roleIds, actor, at),
};

export class D1AccountImportStore<Entry> implements AccountImportStore<Entry> {
  constructor(
    private readonly db: D1Database,
    private readonly kind: Kind<Entry>,
  ) {}

  async findRealms(emails: readonly string[]): Promise<ReadonlyMap<string, Realm>> {
    const { results } = await this.db
      .prepare(
        `SELECT email_normalized AS email, realm FROM users
         WHERE email_normalized IN (SELECT value FROM json_each(?)) LIMIT 100`,
      )
      .bind(JSON.stringify(emails))
      .all<{ email: string; realm: Realm }>();
    return new Map(results.map(({ email, realm }) => [email, realm]));
  }

  async recordCheck(metadata: ImportCheckAudit, actor: Actor, at: number): Promise<void> {
    await this.#audit(this.kind.checked, metadata, actor, at).run();
  }

  async createMany(entries: readonly Entry[], actor: Actor, at: number): Promise<null[]> {
    const work = new D1UnitOfWork(this.db);
    for (const entry of entries)
      for (const statement of this.kind.statements(this.db, entry, actor)) work.add(statement);
    work.add(this.#audit(this.kind.imported, { created: entries.length }, actor, at));
    try {
      await work.commit();
    } catch (error) {
      if (accountConflictFields(error)) throw new StaleVersionError({ cause: error });
      throw error;
    }
    // Akun tidak punya kode.
    return entries.map(() => null);
  }

  #audit(action: AuditAction, metadata: Record<string, number>, actor: Actor, at: number) {
    const { entityType } = this.kind;
    return auditLog(this.db, { actor, action, entityType, entityId: null, metadata, at });
  }
}
