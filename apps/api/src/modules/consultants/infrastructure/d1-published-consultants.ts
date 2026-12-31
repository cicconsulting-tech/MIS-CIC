import { PUBLIC_CONSULTANT_PAGE_SIZE, PUBLIC_EXPERTISE_LIMIT } from "@cic/contracts";
import type {
  PublishedConsultant,
  PublishedConsultantReader,
} from "../application/list-public-consultants";

/**
 * Syarat tampil ke publik (Q-04, 31 Desember 2026): semua yang tercatat, kecuali diarsipkan atau
 * sengaja disembunyikan Tim Pusat. Kesediaan menerima proyek, status akun, dan `consent_records`
 * sengaja tidak diperiksa; akun konsultan baru selalu nonaktif sampai diaktifkan Super Admin (Q-33).
 */
const PUBLISHED = "c.archived_at IS NULL AND c.is_hidden_on_landing = 0";

/** Kolomnya daftar tertutup. Kontak, kode, dan catatan tidak pernah dibaca di sini. */
const LIST = `SELECT c.id, u.full_name AS displayName, ci.name AS city,
    p.code AS provinceCode, p.name AS provinceName,
    (SELECT json_group_array(label) FROM (
      SELECT o.label FROM consultant_options co JOIN master_options o ON o.id = co.option_id
      WHERE co.consultant_id = c.id AND o.set_key = 'expertise' AND o.is_active = 1
      ORDER BY o.sort_order, o.id LIMIT ${PUBLIC_EXPERTISE_LIMIT})) AS expertise
  FROM consultants c
  JOIN users u ON u.id = c.user_id
  JOIN cities ci ON ci.code = c.city_code
  JOIN provinces p ON p.code = ci.province_code
  WHERE ${PUBLISHED}
  ORDER BY u.full_name, c.id LIMIT ? OFFSET ?`;

type Row = {
  id: string;
  displayName: string;
  city: string;
  provinceCode: string;
  provinceName: string;
  expertise: string;
};

export class D1PublishedConsultants implements PublishedConsultantReader {
  constructor(private readonly db: D1Database) {}

  async listPublished(page: number) {
    // Satu baris lebih, untuk mengetahui apakah masih ada halaman berikutnya.
    const { results } = await this.db
      .prepare(LIST)
      .bind(PUBLIC_CONSULTANT_PAGE_SIZE + 1, (page - 1) * PUBLIC_CONSULTANT_PAGE_SIZE)
      .all<Row>();
    const consultants = results.slice(0, PUBLIC_CONSULTANT_PAGE_SIZE).map(
      ({ provinceCode, provinceName, expertise, ...row }): PublishedConsultant => ({
        ...row,
        province: { code: provinceCode, name: provinceName },
        expertise: JSON.parse(expertise) as string[],
      }),
    );
    return { consultants, hasMore: results.length > PUBLIC_CONSULTANT_PAGE_SIZE };
  }
}
