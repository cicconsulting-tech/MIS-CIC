import type { DelegableGroup } from "@cic/contracts";
import { ACTIVE_ACCESS, NOT_ENDED } from "./active-access";

export type ClientAccess = { clientId: string; groups: DelegableGroup[] };

/** Bawaannya tertutup: null berarti orang ini tidak boleh membuka apa pun dari klien proyek itu. */
export class D1ClientAccess {
  constructor(private readonly db: D1Database) {}

  async find(projectId: string, userId: string, at: number): Promise<ClientAccess | null> {
    const { results } = await this.db
      .prepare(
        `SELECT d.client_id AS clientId, g.field_group AS name FROM ${ACTIVE_ACCESS}
         JOIN client_delegation_groups g ON g.delegation_id = d.id
         WHERE d.project_id = ? AND d.user_id = ? AND ${NOT_ENDED} LIMIT 10`,
      )
      .bind(projectId, userId, at)
      .all<{ clientId: string; name: DelegableGroup }>();
    const [first] = results;
    return first ? { clientId: first.clientId, groups: results.map(({ name }) => name) } : null;
  }
}
