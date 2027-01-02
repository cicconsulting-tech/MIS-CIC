import { PUBLIC_CONSULTANT_PAGE_SIZE, PUBLIC_OPTION_LIMIT } from "@cic/contracts";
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

/**
 * Kolomnya daftar tertutup. Kontak, kode, dan catatan tidak pernah dibaca di sini.
 *
 * Orang di halaman itu ditentukan dulu, supaya wilayah dan keahlian hanya dibaca untuk mereka.
 * `CROSS JOIN` mengunci urutannya: mulai dari pilihan milik konsultan, bukan dari semua pilihan.
 */
const LIST = `WITH page AS (
    SELECT c.id, c.city_code, u.full_name FROM consultants c JOIN users u ON u.id = c.user_id
    WHERE ${PUBLISHED} ORDER BY u.full_name, c.id LIMIT ? OFFSET ?)
  SELECT page.id, page.full_name AS displayName, ci.name AS city,
    p.code AS provinceCode, p.name AS provinceName,
    (SELECT json_group_array(json_array(set_key, label)) FROM (
      SELECT o.set_key, o.label
      FROM consultant_options co CROSS JOIN master_options o ON o.id = co.option_id
      WHERE co.consultant_id = page.id AND o.set_key IN ('expertise', 'business_sector')
        AND o.is_active = 1
      ORDER BY o.sort_order, o.id)) AS options
  FROM page
  JOIN cities ci ON ci.code = page.city_code
  JOIN provinces p ON p.code = ci.province_code
  ORDER BY page.full_name, page.id`;

type Row = {
  id: string;
  displayName: string;
  city: string;
  provinceCode: string;
  provinceName: string;
  /** `[kelompok, nama]` untuk setiap pilihan yang masih aktif. */
  options: string;
};

function labelsOf(options: string) {
  const chosen = JSON.parse(options) as [set: string, label: string][];
  return (set: string) =>
    chosen
      .filter(([key]) => key === set)
      .slice(0, PUBLIC_OPTION_LIMIT)
      .map(([, label]) => label);
}

export class D1PublishedConsultants implements PublishedConsultantReader {
  constructor(private readonly db: D1Database) {}

  async listPublished(page: number) {
    // Satu baris lebih, untuk mengetahui apakah masih ada halaman berikutnya.
    const { results } = await this.db
      .prepare(LIST)
      .bind(PUBLIC_CONSULTANT_PAGE_SIZE + 1, (page - 1) * PUBLIC_CONSULTANT_PAGE_SIZE)
      .all<Row>();
    const consultants = results
      .slice(0, PUBLIC_CONSULTANT_PAGE_SIZE)
      .map(({ provinceCode, provinceName, options, ...row }): PublishedConsultant => {
        const labels = labelsOf(options);
        return {
          ...row,
          province: { code: provinceCode, name: provinceName },
          expertise: labels("expertise"),
          industries: labels("business_sector"),
        };
      });
    return { consultants, hasMore: results.length > PUBLIC_CONSULTANT_PAGE_SIZE };
  }
}
