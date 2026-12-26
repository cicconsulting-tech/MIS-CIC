import { DASHBOARD_EXPERTISE_LIMIT, type DashboardConsultants } from "@cic/contracts";
import type { ConsultantSummaryReader } from "../application/ports";

/** Syaratnya sama dengan Database Konsultan tanpa saringan lain. */
const COUNTS = `SELECT COUNT(*) AS total, COUNT(*) FILTER (WHERE is_available = 1) AS available
  FROM consultants WHERE archived_at IS NULL`;

/**
 * `pairs` memuat satu baris per konsultan bersedia dan expertise-nya, dijamin primary key. Semua
 * jumlahnya dihitung dari sana sebelum `LIMIT`, jadi tidak ada kategori yang hilang dari pembaginya.
 *
 * `CROSS JOIN` dan `+` mengunci urutan bacanya dari konsultan. Tanpa itu SQLite bisa mencocokkan
 * setiap konsultan dengan setiap pilihan, puluhan kali lebih banyak baris.
 */
export const EXPERTISE = `WITH pairs AS MATERIALIZED (
    SELECT co.consultant_id, co.option_id
    FROM consultants c CROSS JOIN consultant_options co ON co.consultant_id = c.id
    WHERE c.archived_at IS NULL AND c.is_available = 1
      AND +co.option_id IN (SELECT id FROM master_options WHERE set_key = 'expertise')
  ), counted AS (SELECT option_id, COUNT(*) AS total FROM pairs GROUP BY option_id)
  SELECT o.id, o.label, o.is_active AS isActive, n.total,
    SUM(n.total) OVER () AS assignments, COUNT(*) OVER () AS categories,
    (SELECT COUNT(DISTINCT consultant_id) FROM pairs) AS consultants
  FROM counted n CROSS JOIN master_options o ON o.id = n.option_id
  ORDER BY n.total DESC, o.sort_order, o.id LIMIT ${DASHBOARD_EXPERTISE_LIMIT}`;

type ExpertiseRow = {
  id: string;
  label: string;
  isActive: number;
  total: number;
  assignments: number;
  categories: number;
  consultants: number;
};

export class D1ConsultantSummary implements ConsultantSummaryReader {
  constructor(private readonly db: D1Database) {}

  async count(): Promise<DashboardConsultants> {
    const [counts, expertise] = await this.db.batch<Record<string, unknown>>([
      this.db.prepare(COUNTS),
      this.db.prepare(EXPERTISE),
    ]);
    const row = counts?.results[0] as { total: number; available: number } | undefined;
    const rows = (expertise?.results ?? []) as ExpertiseRow[];
    const { assignments, categories, consultants } = rows[0] ?? {
      assignments: 0,
      categories: 0,
      consultants: 0,
    };
    const shown = rows.reduce((sum, { total }) => sum + total, 0);
    return {
      total: row?.total ?? 0,
      available: row?.available ?? 0,
      expertise: {
        consultants,
        assignments,
        top: rows.map(({ id, label, isActive, total }) => ({
          id,
          label,
          isActive: isActive === 1,
          total,
        })),
        others: { categories: categories - rows.length, assignments: assignments - shown },
      },
    };
  }
}
