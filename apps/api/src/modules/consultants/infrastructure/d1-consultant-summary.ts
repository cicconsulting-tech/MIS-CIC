import type { DashboardConsultants } from "@cic/contracts";
import type { ConsultantSummaryReader } from "../application/ports";

/** Sama dengan jumlah di Database Konsultan tanpa saringan lain. */
export class D1ConsultantSummary implements ConsultantSummaryReader {
  constructor(private readonly db: D1Database) {}

  async count(): Promise<DashboardConsultants> {
    const row = await this.db
      .prepare(
        `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_available = 1) AS available
         FROM consultants WHERE archived_at IS NULL`,
      )
      .first<DashboardConsultants>();
    return { total: row?.total ?? 0, available: row?.available ?? 0 };
  }
}
