import {
  type MemberDirectoryPage,
  type MemberDirectoryRow,
  type MemberDirectorySearch,
  phoneSearchDigits,
} from "@cic/contracts";
import {
  FULL_MEMBER_COLUMNS,
  FULL_MEMBER_SEARCH,
  LIMITED_MEMBER_COLUMNS,
  LIMITED_MEMBER_SEARCH,
  MEMBERS,
} from "../../identity/public";
import type { DirectoryScope, MemberDirectoryReader } from "../application/member-directory";

type Value = string | number;
type Statement = { sql: string; args: Value[] };

/** Alias `k` untuk klien, karena `c` dipakai kolom Member untuk kota. */
const CLIENT_COLUMNS = `k.id AS clientId, k.code, k.business_name AS clientBusiness,
  (SELECT label FROM master_options WHERE id = k.sector_option_id) AS clientSector,
  (SELECT name FROM cities WHERE code = k.city_code) AS clientCity,
  (SELECT p.name FROM cities x JOIN provinces p ON p.code = x.province_code
    WHERE x.code = k.city_code) AS clientProvince,
  (SELECT full_name FROM users WHERE id = k.pic_user_id) AS pic,
  s.key AS stageKey, s.label AS stageLabel, k.archived_at AS archivedAt`;
/**
 * Klien tanpa akun yang nomornya dipakai Member, dan sebaliknya. Daftar nomor Member dibaca sekali
 * untuk satu kueri, bukan sekali per baris, karena tidak punya index.
 */
const SAME_PHONE = `CASE WHEN m.id IS NULL
  THEN k.owner_phone_e164 IN (
    SELECT phone_e164 FROM users WHERE realm = 'member' AND phone_e164 IS NOT NULL)
  ELSE EXISTS (SELECT 1 FROM clients d WHERE d.owner_phone_e164 = u.phone_e164
    AND d.member_id IS NULL AND d.archived_at IS NULL) END`;

class Conditions {
  readonly #sql: string[] = [];
  readonly args: Value[] = [];
  /** Salah satu syarat cukup. Nilainya dipakai sekali untuk setiap `?` di dalamnya. */
  any(options: string[], value: string) {
    if (!value) return;
    for (const option of options)
      this.args.push(...Array<string>(option.split("?").length - 1).fill(value));
    this.#sql.push(`(${options.join(" OR ")})`);
  }
  add(sql: string) {
    this.#sql.push(sql);
  }
  get where() {
    return this.#sql.length > 0 ? `WHERE ${this.#sql.join(" AND ")}` : "";
  }
}

const inProvince = (column: string) =>
  `${column} IN (SELECT code FROM cities WHERE province_code = ?)`;
const has = (column: string) => `instr(lower(${column}), lower(?)) > 0`;

/** Pencarian teks dan nomor punya nilai berbeda, jadi digabung tersendiri. */
function addSearch(to: Conditions, q: string, columns: readonly string[], phones: string[]) {
  if (!q) return;
  const digits = phones.length > 0 ? phoneSearchDigits(q) : null;
  const matches = columns.map(has);
  to.args.push(...columns.map(() => q));
  if (digits) {
    matches.push(...phones.map((phone) => `instr(${phone}, ?) > 0`));
    to.args.push(...phones.map(() => digits));
  }
  to.add(`(${matches.join(" OR ")})`);
}

const STAGE = "k.crm_stage_id = (SELECT id FROM crm_stages WHERE key = ?)";
const clientSearch = ({ seesOwner }: DirectoryScope) => [
  "k.business_name",
  "k.code",
  ...(seesOwner ? ["k.owner_name"] : []),
];

/** Member, bersama data kliennya bila ada dan boleh dilihat. */
function memberPart(search: MemberDirectorySearch, scope: DirectoryScope): Statement | null {
  if (search.kind === "client") return null;
  const { seesClients, seesContact, seesOwner } = scope;
  const filters = new Conditions();
  const also = (sql: string) => (seesClients ? [sql] : []);
  filters.any(["u.status = ?"], search.status === "all" ? "" : search.status);
  filters.any(
    ["m.business_sector_option_id = ?", ...also("k.sector_option_id = ?")],
    search.sector,
  );
  filters.any([inProvince("m.city_code"), ...also(inProvince("k.city_code"))], search.province);
  filters.any([STAGE], search.stage);
  if (search.kind !== "all") filters.add(`k.id IS ${search.kind === "member" ? "" : "NOT "}NULL`);
  if (search.archive === "archived") filters.add("k.archived_at IS NOT NULL");
  addSearch(
    filters,
    search.q,
    [
      ...(seesContact ? FULL_MEMBER_SEARCH : LIMITED_MEMBER_SEARCH),
      ...(seesClients ? clientSearch(scope) : []),
    ],
    ["u.phone_e164", ...(seesClients && seesOwner ? ["k.owner_phone_e164"] : [])],
  );
  return {
    sql: `SELECT m.id AS member_id, ${seesClients ? "k.id" : "NULL"} AS client_id,
        u.full_name AS sort_name, m.created_at AS listed_at, m.list_key AS tie
      FROM ${MEMBERS} ${seesClients ? "LEFT JOIN clients k ON k.member_id = m.id" : ""}
      ${filters.where}`,
    args: filters.args,
  };
}

/** Klien yang belum punya akun. */
function clientPart(search: MemberDirectorySearch, scope: DirectoryScope): Statement | null {
  const wantsOthers = search.kind === "member" || search.kind === "member_client";
  // Status adalah status akun, jadi yang tanpa akun tidak pernah cocok.
  if (!scope.seesClients || wantsOthers || search.status !== "all") return null;
  const filters = new Conditions();
  filters.add("k.member_id IS NULL");
  filters.add(`k.archived_at IS ${search.archive === "active" ? "" : "NOT "}NULL`);
  filters.any(["k.sector_option_id = ?"], search.sector);
  filters.any([inProvince("k.city_code")], search.province);
  filters.any([STAGE], search.stage);
  addSearch(
    filters,
    search.q,
    [...clientSearch(scope), "(SELECT name FROM cities WHERE code = k.city_code)"],
    scope.seesOwner ? ["k.owner_phone_e164"] : [],
  );
  return {
    sql: `SELECT NULL AS member_id, k.id AS client_id,
        ${scope.seesOwner ? "k.owner_name" : "k.business_name"} AS sort_name, k.created_at AS listed_at, k.id AS tie
      FROM clients k ${filters.where}`,
    args: filters.args,
  };
}

/** Diekspor supaya test memeriksa kolom yang benar-benar dibaca. Null berarti pasti kosong. */
export function directoryStatements(
  search: MemberDirectorySearch,
  scope: DirectoryScope,
): { rows: Statement; total: Statement } | null {
  const parts = [memberPart(search, scope), clientPart(search, scope)].filter((part) => !!part);
  if (parts.length === 0) return null;
  const people = parts.map(({ sql }) => sql).join("\n UNION ALL ");
  const args = parts.flatMap((part) => part.args);
  const order =
    search.sort === "name:asc" ? "sort_name COLLATE NOCASE, tie" : "listed_at DESC, tie";
  const { seesClients, seesOwner } = scope;
  return {
    // Halaman dipilih lebih dulu, lalu rinciannya dibaca untuk paling banyak 50 baris.
    rows: {
      sql: `WITH people AS (${people}),
        picked AS MATERIALIZED (SELECT * FROM people ORDER BY ${order} LIMIT ? OFFSET ?)
        SELECT picked.member_id AS memberId,
          ${scope.seesContact ? FULL_MEMBER_COLUMNS : LIMITED_MEMBER_COLUMNS}
          ${seesClients ? `, ${CLIENT_COLUMNS}` : ""}
          ${seesClients && seesOwner ? `, k.owner_name AS ownerName, k.owner_phone_e164 AS ownerPhoneE164, ${SAME_PHONE} AS samePhone` : ""}
        FROM picked LEFT JOIN members m ON m.id = picked.member_id
        LEFT JOIN users u ON u.id = m.user_id LEFT JOIN cities c ON c.code = m.city_code
        ${seesClients ? "LEFT JOIN clients k ON k.id = picked.client_id LEFT JOIN crm_stages s ON s.id = k.crm_stage_id" : ""}
        ORDER BY ${order}`,
      args: [...args, search.pageSize, (search.page - 1) * search.pageSize],
    },
    total: { sql: `SELECT COUNT(*) AS total FROM (${people})`, args },
  };
}

type Row = Record<string, unknown> & {
  memberId: string | null;
  clientId?: string | null;
  archivedAt?: number | null;
  samePhone?: number;
};
const LIMITED_KEYS = [
  "name",
  "phoneE164",
  "businessName",
  "sector",
  "city",
  "province",
  "status",
] as const;
const FULL_KEYS = [
  ...LIMITED_KEYS,
  "id",
  "version",
  "email",
  "districtName",
  "businessAddress",
  "registeredOn",
] as const;

function toRow(row: Row, { seesContact, seesOwner }: DirectoryScope): MemberDirectoryRow {
  const keys = seesContact ? FULL_KEYS : LIMITED_KEYS;
  // Bentuknya dijaga skema kontrak di test dan di layar.
  return {
    member: row.memberId === null ? null : Object.fromEntries(keys.map((key) => [key, row[key]])),
    client: row.clientId
      ? {
          id: row.clientId,
          code: row.code,
          businessName: row.clientBusiness,
          ...(seesOwner && { ownerName: row.ownerName, ownerPhoneE164: row.ownerPhoneE164 }),
          sector: row.clientSector,
          city: row.clientCity,
          province: row.clientProvince,
          pic: row.pic,
          stage: { key: row.stageKey, label: row.stageLabel },
          archivedAt: row.archivedAt ? new Date(row.archivedAt).toISOString() : null,
        }
      : null,
    hasSamePhone: row.samePhone === 1,
  } as MemberDirectoryRow;
}

export class D1MemberDirectoryReader implements MemberDirectoryReader {
  constructor(private readonly db: D1Database) {}

  async search(search: MemberDirectorySearch, scope: DirectoryScope): Promise<MemberDirectoryPage> {
    const statements = directoryStatements(search, scope);
    const [found, counted] = statements
      ? await this.db.batch<Record<string, unknown>>(
          [statements.rows, statements.total].map(({ sql, args }) =>
            this.db.prepare(sql).bind(...args),
          ),
        )
      : [];
    return {
      view: scope.seesContact ? "full" : "limited",
      data: ((found?.results ?? []) as Row[]).map((row) => toRow(row, scope)),
      meta: {
        page: search.page,
        pageSize: search.pageSize,
        total: Number(counted?.results[0]?.total ?? 0),
      },
    } as MemberDirectoryPage;
  }
}
