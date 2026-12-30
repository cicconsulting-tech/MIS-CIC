import { PUBLIC_CONSULTANT_LIMIT, PUBLIC_EXPERTISE_LIMIT } from "@cic/contracts";
import type {
  PublishedConsultant,
  PublishedConsultantReader,
} from "../application/list-public-consultants";
import { VALID_CONSULTANT } from "./assignable-consultant";

/**
 * Syarat tampil ke publik (Q-04). `is_hidden_on_landing = 0` saja bukan persetujuan: konsultannya
 * sendiri harus punya persetujuan `public_profile` yang belum ditarik.
 */
const PUBLISHED = `c.archived_at IS NULL AND c.is_hidden_on_landing = 0 AND ${VALID_CONSULTANT}
  AND EXISTS (SELECT 1 FROM consent_records cr
    WHERE cr.user_id = u.id AND cr.purpose = 'public_profile' AND cr.withdrawn_at IS NULL)`;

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
  ORDER BY u.full_name, c.id LIMIT ${PUBLIC_CONSULTANT_LIMIT}`;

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

  async listPublished(): Promise<PublishedConsultant[]> {
    const { results } = await this.db.prepare(LIST).all<Row>();
    return results.map(({ provinceCode, provinceName, expertise, ...row }) => ({
      ...row,
      province: { code: provinceCode, name: provinceName },
      expertise: JSON.parse(expertise) as string[],
    }));
  }
}
