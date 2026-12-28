import type { DelegableGroup, DelegatedClient } from "@cic/contracts";
import { clientGroupColumns, readClientGroups } from "../../clients/public";
import type { ClientAccess, ClientAccessStore } from "../application/ports";
import { ACTIVE_ACCESS, NOT_ENDED } from "./active-access";

/** Kelompok delegasi ini yang belum dicatat hari itu, selama aksesnya masih berlaku. */
const UNRECORDED = `FROM ${ACTIVE_ACCESS}
  JOIN client_delegation_groups g ON g.delegation_id = d.id
  WHERE d.id = ? AND d.user_id = ? AND ${NOT_ENDED} AND NOT EXISTS (
    SELECT 1 FROM client_access_days a
    WHERE a.user_id = d.user_id AND a.project_id = d.project_id AND a.client_id = d.client_id
      AND a.field_group = g.field_group AND a.day_on = ?)`;

export class D1ClientAccess implements ClientAccessStore {
  constructor(private readonly db: D1Database) {}

  async find(projectId: string, userId: string, at: number): Promise<ClientAccess | null> {
    const { results } = await this.db
      .prepare(
        `SELECT d.id, g.field_group AS name FROM ${ACTIVE_ACCESS}
         JOIN client_delegation_groups g ON g.delegation_id = d.id
         WHERE d.project_id = ? AND d.user_id = ? AND ${NOT_ENDED} LIMIT 10`,
      )
      .bind(projectId, userId, at)
      .all<{ id: string; name: DelegableGroup }>();
    const [first] = results;
    return first ? { delegationId: first.id, groups: results.map(({ name }) => name) } : null;
  }

  /**
   * Data dan catatannya satu transaksi: bila catatannya gagal ditulis, datanya tidak dikirim. Syarat
   * aksesnya diperiksa lagi di query yang sama, dan hanya kolom kelompoknya yang di-`SELECT`.
   */
  async open(
    { delegationId, groups }: ClientAccess,
    { userId, at, day }: { userId: string; at: number; day: string },
  ): Promise<DelegatedClient | null> {
    const [client] = await this.db.batch<Record<string, string | number | null>>([
      this.db
        .prepare(
          `SELECT ${clientGroupColumns(groups)} FROM ${ACTIVE_ACCESS}
           WHERE d.id = ? AND d.user_id = ? AND ${NOT_ENDED} LIMIT 1`,
        )
        .bind(delegationId, userId, at),
      // Sekali per hari WIB untuk setiap kelompok (Q-52). Kelompoknya saja, tanpa isinya.
      this.db
        .prepare(
          `INSERT INTO audit_logs
             (occurred_at, actor_user_id, action, entity_type, entity_id, metadata_json)
           SELECT ?, d.user_id, 'client.data-opened', 'client', d.client_id,
             json_object('projectId', d.project_id, 'group', g.field_group)
           ${UNRECORDED}`,
        )
        .bind(at, delegationId, userId, at, day),
      this.db
        .prepare(
          `INSERT INTO client_access_days
             (user_id, project_id, client_id, field_group, day_on, opened_at)
           SELECT d.user_id, d.project_id, d.client_id, g.field_group, ?, ?
           ${UNRECORDED}`,
        )
        .bind(day, at, delegationId, userId, at, day),
    ]);
    const row = client?.results[0];
    return row ? { groups: readClientGroups(row, groups) } : null;
  }
}
