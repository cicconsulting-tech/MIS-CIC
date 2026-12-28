import type { DelegableGroup } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { BusinessRuleError } from "../../../kernel/app-error";
import { auditLog } from "../../../platform/database/audit-log";
import { CLIENT_IS_CLOSED } from "../../clients/public";
import { VALID_CONSULTANT } from "../../consultants/public";
import type { DelegationChange, DelegationStore, Target } from "../application/ports";
import { changeProject } from "./change-statement";

export class D1ProjectDelegations implements DelegationStore {
  constructor(private readonly db: D1Database) {}

  async findContext(projectId: string, userId: string) {
    const [groups, state] = await this.db.batch<Record<string, unknown>>([
      this.db
        .prepare(
          `SELECT g.field_group AS name FROM client_delegations d
           JOIN client_delegation_groups g ON g.delegation_id = d.id
           WHERE d.project_id = ? AND d.user_id = ? AND d.revoked_at IS NULL LIMIT 10`,
        )
        .bind(projectId, userId),
      this.db
        .prepare(
          `SELECT p.version, ${CLIENT_IS_CLOSED} AS closed,
             EXISTS (SELECT 1 FROM users u WHERE u.id = ? AND ${VALID_CONSULTANT}) AS valid
           FROM projects p JOIN clients c ON c.id = p.client_id WHERE p.id = ?`,
        )
        .bind(userId, projectId),
    ]);
    const found = state?.results[0] as { version: number; closed: number; valid: number };
    return {
      version: found.version,
      current: ((groups?.results ?? []) as { name: DelegableGroup }[]).map(({ name }) => name),
      clientIsClosed: found.closed === 1,
      recipientIsValid: found.valid === 1,
    };
  }

  /**
   * Delegasi lama ditutup dan yang baru dibuat, supaya riwayat dan alasannya utuh. Klien dibaca dari
   * proyeknya, dan syaratnya diperiksa lagi saat batch berjalan.
   */
  async replace(target: Target, change: DelegationChange, actor: Actor): Promise<void> {
    const { id, userId, before, groups, reason } = change;
    const work = changeProject(this.db, target);
    if (before.length > 0)
      work.addVersioned(
        this.db
          .prepare(
            `UPDATE client_delegations SET revoked_at = ?, revoked_by = ?, revoke_reason = ?
             WHERE project_id = ? AND user_id = ? AND revoked_at IS NULL`,
          )
          .bind(target.at, actor.userId, reason, target.id, userId),
      );
    if (groups.length > 0)
      work
        .addVersioned(
          this.db
            .prepare(
              `INSERT INTO client_delegations
                 (id, client_id, user_id, project_id, grant_reason, granted_by, granted_at)
               SELECT ?, c.id, u.id, p.id, ?, ?, ?
               FROM projects p JOIN clients c ON c.id = p.client_id
               JOIN project_members m ON m.project_id = p.id AND m.left_at IS NULL
                 AND m.project_role IN ('lead', 'consultant')
               JOIN users u ON u.id = m.user_id
               WHERE p.id = ? AND u.id = ? AND NOT ${CLIENT_IS_CLOSED} AND ${VALID_CONSULTANT}`,
            )
            .bind(id, reason, actor.userId, target.at, target.id, userId),
        )
        .add(
          this.db
            .prepare(
              `INSERT INTO client_delegation_groups (delegation_id, field_group)
               SELECT ?, value FROM json_each(?)`,
            )
            .bind(id, JSON.stringify(groups)),
        );
    work.add(
      auditLog(this.db, {
        actor,
        action: "project.delegation-changed",
        entityType: "project",
        entityId: target.id,
        // Alasannya hanya tersimpan di baris delegasi, yang dibaca pemegang izin memberi delegasi.
        metadata: { userId, from: before, to: groups },
        at: target.at,
      }),
    );
    try {
      await work.commit();
    } catch (error) {
      if (error instanceof Error && error.message.includes("project_is_closed"))
        throw new BusinessRuleError("Proyek ini sudah ditutup, jadi tidak bisa diubah.", {
          cause: error,
        });
      throw error;
    }
  }
}
