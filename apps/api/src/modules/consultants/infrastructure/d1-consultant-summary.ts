import { DASHBOARD_EXPERTISE_LIMIT, type DashboardConsultants } from "@cic/contracts";
import type { ConsultantSummaryReader } from "../application/ports";

/** Syaratnya sama dengan Database Konsultan tanpa saringan lain. */
const COUNTS = `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_available = 1) AS available
  FROM consultants WHERE archived_at IS NULL`;
/** Seperti prototipe, hanya konsultan yang bersedia. Pilihan nonaktif yang masih dipakai ikut. */
const EXPERTISE = `SELECT o.id, o.label, COUNT(*) AS total
  FROM consultants c JOIN consultant_options co ON co.consultant_id = c.id
    JOIN master_options o ON o.id = co.option_id AND o.set_key = 'expertise'
  WHERE c.archived_at IS NULL AND c.is_available = 1
  GROUP BY o.id ORDER BY total DESC, o.sort_order, o.id LIMIT ${DASHBOARD_EXPERTISE_LIMIT}`;

export class D1ConsultantSummary implements ConsultantSummaryReader {
  constructor(private readonly db: D1Database) {}

  async count(): Promise<DashboardConsultants> {
    const [counts, expertise] = await this.db.batch<Record<string, unknown>>([
      this.db.prepare(COUNTS),
      this.db.prepare(EXPERTISE),
    ]);
    const row = counts?.results[0] as { total: number; available: number } | undefined;
    return {
      total: row?.total ?? 0,
      available: row?.available ?? 0,
      expertise: (expertise?.results ?? []) as DashboardConsultants["expertise"],
    };
  }
}
