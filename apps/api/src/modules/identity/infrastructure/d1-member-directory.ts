import {
  type FullMember,
  type LimitedMember,
  type MemberFilterOptions,
  type MemberSearch,
  phoneSearchDigits,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ConflictError } from "../../../kernel/app-error";
import { auditLog } from "../../../platform/database/audit-log";
import { D1UnitOfWork } from "../../../platform/database/d1-unit-of-work";
import type {
  MemberDirectory,
  MemberStatus,
  NewManualMember,
  StatusChange,
} from "../application/members";
import { accountConflictFields } from "./account-statements";
import { newMemberAccount, PENDING_MEMBER_CONSENT } from "./member-account-statements";

/**
 * Urutan kedua selalu `list_key`: acak dan tetap. ID adalah UUIDv7 yang memuat waktu daftar, jadi
 * tidak dipakai mengurutkan, begitu juga `rowid`.
 */
const SORTS: Record<MemberSearch["sort"], string> = {
  "name:asc": "u.full_name COLLATE NOCASE, m.list_key",
  "createdAt:desc": "m.created_at DESC, m.list_key",
};

const LIMITED_COLUMNS = `u.full_name AS name, u.phone_e164 AS phoneE164,
  m.business_name AS businessName,
  (SELECT label FROM master_options WHERE id = m.business_sector_option_id) AS sector,
  c.name AS city, (SELECT name FROM provinces WHERE code = c.province_code) AS province, u.status`;
const FULL_COLUMNS = `${LIMITED_COLUMNS}, m.id, u.version, u.email,
  m.district_name AS districtName, m.business_address AS businessAddress,
  date(m.created_at / 1000, 'unixepoch', '+7 hours') AS registeredOn`;

const MEMBERS = "members m JOIN users u ON u.id = m.user_id AND u.realm = 'member'";
const LIMITED_SEARCH = [
  "u.full_name",
  "m.business_name",
  "(SELECT name FROM cities WHERE code = m.city_code)",
];
const FULL_SEARCH = [...LIMITED_SEARCH, "u.email", "m.district_name"];

type View = "full" | "limited";
type Statement = { sql: string; args: (string | number)[] };

/** Diekspor supaya test memeriksa kolom yang benar-benar dibaca, disaring, dan diurutkan. */
export function memberStatements(
  search: MemberSearch,
  view: View,
): { rows: Statement; total: Statement } {
  const where: string[] = [];
  const args: string[] = [];
  const add = (sql: string, value: string) => {
    if (!value) return;
    where.push(sql);
    args.push(value);
  };
  add("u.status = ?", search.status === "all" ? "" : search.status);
  add("m.business_sector_option_id = ?", search.sector);
  add("m.city_code IN (SELECT code FROM cities WHERE province_code = ?)", search.province);
  if (search.q) {
    const columns = view === "full" ? FULL_SEARCH : LIMITED_SEARCH;
    const matches = columns.map((column) => `instr(lower(${column}), lower(?)) > 0`);
    args.push(...columns.map(() => search.q));
    const digits = phoneSearchDigits(search.q);
    if (digits) {
      matches.push("instr(u.phone_e164, ?) > 0");
      args.push(digits);
    }
    where.push(`(${matches.join(" OR ")})`);
  }
  const filter = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  const order = SORTS[search.sort];
  return {
    // Halaman dipilih lebih dulu, lalu nama-nama acuannya dibaca untuk paling banyak 50 baris.
    rows: {
      sql: `WITH picked AS (
          SELECT m.user_id FROM ${MEMBERS} ${filter} ORDER BY ${order} LIMIT ? OFFSET ?
        )
        SELECT ${view === "full" ? FULL_COLUMNS : LIMITED_COLUMNS}
        FROM picked JOIN members m ON m.user_id = picked.user_id JOIN users u ON u.id = m.user_id
        LEFT JOIN cities c ON c.code = m.city_code
        ORDER BY ${order}`,
      args: [...args, search.pageSize, (search.page - 1) * search.pageSize],
    },
    total: { sql: `SELECT COUNT(*) AS total FROM ${MEMBERS} ${filter}`, args },
  };
}

export class D1MemberDirectory implements MemberDirectory {
  constructor(private readonly db: D1Database) {}

  async createManual(member: NewManualMember, actor: Actor): Promise<void> {
    const work = new D1UnitOfWork(this.db);
    for (const statement of newMemberAccount(this.db, member, { grantedBy: actor.userId })) {
      work.add(statement);
    }
    try {
      await work
        .add(
          auditLog(this.db, {
            actor,
            action: "member.created",
            entityType: "member",
            entityId: member.id,
            at: member.at,
          }),
        )
        .commit();
    } catch (error) {
      if (accountConflictFields(error)?.email) {
        throw new ConflictError("Email ini sudah dipakai akun lain.");
      }
      throw error;
    }
  }

  full(search: MemberSearch) {
    return this.#search<FullMember>(search, "full");
  }

  limited(search: MemberSearch) {
    return this.#search<LimitedMember>(search, "limited");
  }

  async #search<Row>(search: MemberSearch, view: View): Promise<{ data: Row[]; total: number }> {
    const { rows, total } = memberStatements(search, view);
    const [found, counted] = await this.db.batch<Record<string, unknown>>(
      [rows, total].map(({ sql, args }) => this.db.prepare(sql).bind(...args)),
    );
    return {
      data: (found?.results ?? []) as Row[],
      total: Number(counted?.results[0]?.total ?? 0),
    };
  }

  async filterOptions(): Promise<MemberFilterOptions> {
    const { results } = await this.db
      .prepare(
        `SELECT id, label FROM master_options WHERE set_key = 'business_sector'
         ORDER BY sort_order, id LIMIT 100`,
      )
      .all<{ id: string; label: string }>();
    return { sectors: results };
  }

  async findAccount(memberId: string) {
    const row = await this.db
      .prepare(
        `SELECT u.id AS userId, u.status, u.version,
           CASE WHEN u.disabled_reason = ? THEN 1 ELSE 0 END AS awaitingConsent
         FROM ${MEMBERS} WHERE m.id = ? LIMIT 1`,
      )
      .bind(PENDING_MEMBER_CONSENT, memberId)
      .first<{ userId: string; status: MemberStatus; version: number; awaitingConsent: number }>();
    return row && { ...row, awaitingConsent: row.awaitingConsent === 1 };
  }

  async changeStatus(
    { memberId, userId, to, version, at }: StatusChange,
    actor: Actor,
  ): Promise<void> {
    await new D1UnitOfWork(this.db)
      .addVersioned(
        this.db
          .prepare(
            `UPDATE users SET status = ?, updated_at = ?, version = version + 1
             WHERE id = ? AND realm = 'member' AND version = ? AND status <> ?
               AND (? <> 'active' OR disabled_reason IS NOT ?)`,
          )
          .bind(to, at, userId, version, to, to, PENDING_MEMBER_CONSENT),
      )
      // Juga saat mengaktifkan: sesi yang masih tertinggal tidak boleh ikut hidup lagi.
      .add(
        this.db
          .prepare("UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL")
          .bind(at, userId),
      )
      .add(
        auditLog(this.db, {
          actor,
          action: to === "disabled" ? "member.disabled" : "member.enabled",
          entityType: "member",
          entityId: memberId,
          at,
        }),
      )
      .commit();
  }
}
