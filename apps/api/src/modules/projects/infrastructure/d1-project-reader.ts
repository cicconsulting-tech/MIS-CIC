import {
  type ActiveDelegation,
  delegableGroupSchema,
  type ProjectClientOptions,
  type ProjectDetail,
  type ProjectListQuery,
  type ProjectMemberOptions,
  type ProjectMemberOptionsQuery,
  type ProjectPage,
} from "@cic/contracts";
import { ACTIVE_ACCESS, NOT_ENDED } from "../../client-access/public";
import { CLIENT_IS_CLOSED, NOT_YET_QUALIFIED, READY_FOR_ASSESSMENT } from "../../clients/public";
import {
  hasExpertise,
  servesProvince,
  UNASSIGNABLE_CONSULTANT,
  UNASSIGNABLE_REASON,
} from "../../consultants/public";
import type { ProjectReader } from "../application/ports";
import { nextStatuses, type ProjectRole, type Viewer } from "../domain/project";
import { eligibleFor, ORIGIN } from "./people";

const OPTION_LIMIT = 50;
/** Yang belum bisa dipilih hanya petunjuk; sisanya ditemukan lewat pencarian. */
const NOT_READY_LIMIT = 10;
/** Riwayat anggota yang sudah keluar tidak dibaca. */
const MEMBER_LIMIT = 200;

const ASSIGNED_COLUMNS = `p.id, p.code, p.type, p.status, p.starts_on, p.target_ends_on,
  (SELECT u.full_name FROM project_members l JOIN users u ON u.id = l.user_id
   WHERE l.project_id = p.id AND l.project_role = 'lead' AND l.left_at IS NULL) AS lead_name`;
/** Nama proyek ikut di sini: teks bebas yang bisa menyebut nama usaha klien (Q-57). */
const CENTRAL_COLUMNS = `${ASSIGNED_COLUMNS}, p.name, p.status_reason, c.id AS client_id,
  c.business_name, ${CLIENT_IS_CLOSED} AS client_is_closed`;
const columnsFor = ({ scope }: Viewer) => (scope === "all" ? CENTRAL_COLUMNS : ASSIGNED_COLUMNS);
const clientFor = ({ scope }: Viewer) =>
  scope === "all" ? "JOIN clients c ON c.id = p.client_id" : "";
const FOLLOWED = `p.id IN (SELECT project_id FROM project_members
  WHERE user_id = ? AND left_at IS NULL)`;

type Statement = { sql: string; args: (string | number)[] };

/** Diekspor supaya test memeriksa kolom dan rencana query yang benar-benar dipakai. */
export function listStatements(
  query: ProjectListQuery,
  viewer: Viewer,
): { rows: Statement; total: Statement } {
  const where: string[] = [];
  const args: string[] = [];
  const add = (sql: string, ...values: string[]) => {
    where.push(sql);
    args.push(...values);
  };
  if (viewer.scope === "assigned") add(FOLLOWED, viewer.userId);
  if (query.type !== "all") add("p.type = ?", query.type);
  if (query.status !== "all") add("p.status = ?", query.status);
  if (query.clientId) add("p.client_id = ?", query.clientId);
  if (query.q) {
    // Cakupan `assigned` hanya mencari kode, supaya hasilnya tidak memberi tahu nama klien.
    const columns = viewer.scope === "all" ? ["p.code", "p.name", "c.business_name"] : ["p.code"];
    add(
      `(${columns.map((column) => `instr(lower(${column}), lower(?)) > 0`).join(" OR ")})`,
      ...columns.map(() => query.q),
    );
  }
  const filter = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";
  return {
    rows: {
      sql: `SELECT ${columnsFor(viewer)} FROM projects p ${clientFor(viewer)} ${filter}
            ORDER BY p.created_at DESC, p.id DESC LIMIT ? OFFSET ?`,
      args: [...args, query.pageSize, (query.page - 1) * query.pageSize],
    },
    total: {
      sql: `SELECT COUNT(*) AS total FROM projects p ${query.q ? clientFor(viewer) : ""} ${filter}`,
      args,
    },
  };
}

type AssignedRow = {
  id: string;
  code: string;
  type: "assessment" | "engagement";
  status: ProjectListQueryStatus;
  starts_on: string | null;
  target_ends_on: string | null;
  lead_name: string;
};
type ProjectListQueryStatus = Exclude<ProjectListQuery["status"], "all">;
type CentralRow = AssignedRow & {
  name: string;
  status_reason: string | null;
  client_id: string;
  business_name: string;
  client_is_closed: number;
};

const toAssigned = (row: AssignedRow) => ({
  id: row.id,
  code: row.code,
  type: row.type,
  status: row.status,
  startsOn: row.starts_on,
  targetEndsOn: row.target_ends_on,
  leadName: row.lead_name,
});
const toCentral = (row: CentralRow) => ({
  ...toAssigned(row),
  central: {
    name: row.name,
    statusReason: row.status_reason,
    client: {
      id: row.client_id,
      businessName: row.business_name,
      isClosed: row.client_is_closed === 1,
    },
  },
});

type SeatRow = {
  id: string;
  name: string;
  role: ProjectRole;
  origin: "central" | "regional";
  joinedOn: string;
  reason?: string | null;
  grantedOn?: string | null;
  groups?: string | null;
};
/** Kolomnya hanya dibaca untuk yang berhak memberi delegasi. */
const DELEGATION_COLUMNS = `, d.grant_reason AS reason,
  date(d.granted_at / 1000, 'unixepoch', '+7 hours') AS grantedOn,
  (SELECT group_concat(field_group) FROM client_delegation_groups WHERE delegation_id = d.id) AS groups`;
/** Syaratnya sama dengan pembukaan datanya, supaya yang tampil aktif memang bisa dipakai. */
const DELEGATION_JOIN = `LEFT JOIN client_delegations d ON d.user_id = m.user_id AND d.id IN (
  SELECT d.id FROM ${ACTIVE_ACCESS} WHERE d.project_id = ? AND ${NOT_ENDED})`;

const toMember = ({ name, role, origin, joinedOn }: SeatRow) => ({ name, role, origin, joinedOn });
function toDelegation({ reason, grantedOn, groups }: SeatRow): ActiveDelegation | null {
  if (!reason || !grantedOn || !groups) return null;
  const names = groups.split(",");
  return {
    groups: delegableGroupSchema.options.filter((group) => names.includes(group)),
    reason,
    grantedOn,
  };
}

export class D1ProjectReader implements ProjectReader {
  constructor(private readonly db: D1Database) {}

  async list(query: ProjectListQuery, viewer: Viewer): Promise<ProjectPage> {
    const { rows, total } = listStatements(query, viewer);
    const [found, counted] = await this.db.batch<Record<string, unknown>>(
      [rows, total].map(({ sql, args }) => this.db.prepare(sql).bind(...args)),
    );
    const meta = {
      page: query.page,
      pageSize: query.pageSize,
      total: Number(counted?.results[0]?.total ?? 0),
    };
    return viewer.scope === "all"
      ? { scope: "all", data: ((found?.results ?? []) as CentralRow[]).map(toCentral), meta }
      : {
          scope: "assigned",
          data: ((found?.results ?? []) as AssignedRow[]).map(toAssigned),
          meta,
        };
  }

  /** Keanggotaannya diperiksa di setiap query, jadi yang sudah keluar tidak membaca apa pun. */
  async find(
    id: string,
    viewer: Viewer,
    { manages, delegates, at }: { manages: boolean; delegates: boolean; at: number },
  ): Promise<ProjectDetail | null> {
    const seesDelegations = viewer.scope === "all" && delegates;
    const followed = viewer.scope === "assigned" ? `AND ${FOLLOWED}` : "";
    const args = viewer.scope === "assigned" ? [id, viewer.userId] : [id];
    const [project, people] = await this.db.batch<Record<string, unknown>>([
      this.db
        .prepare(
          `SELECT ${columnsFor(viewer)}${manages ? ", p.version" : ""}
           FROM projects p ${clientFor(viewer)} WHERE p.id = ? ${followed} LIMIT 1`,
        )
        .bind(...args),
      this.db
        .prepare(
          `SELECT m.id, u.full_name AS name, m.project_role AS role, ${ORIGIN} AS origin,
             date(m.joined_at / 1000, 'unixepoch', '+7 hours') AS joinedOn
             ${seesDelegations ? DELEGATION_COLUMNS : ""}
           FROM projects p JOIN project_members m ON m.project_id = p.id
           JOIN users u ON u.id = m.user_id
           ${seesDelegations ? DELEGATION_JOIN : ""}
           WHERE p.id = ? ${followed} AND m.left_at IS NULL
           ORDER BY m.project_role <> 'lead', u.full_name COLLATE NOCASE, m.id LIMIT ?`,
        )
        .bind(...(seesDelegations ? [id, at] : []), ...args, MEMBER_LIMIT),
    ]);
    const row = project?.results[0];
    if (!row) return null;
    const seats = (people?.results ?? []) as SeatRow[];
    if (viewer.scope === "assigned")
      return {
        scope: "assigned",
        ...toAssigned(row as AssignedRow),
        members: seats.map(toMember),
      };
    const central = row as CentralRow & { version?: number };
    return {
      scope: "all",
      ...toCentral(central),
      members: seats.map((seat) => ({
        ...toMember(seat),
        ...((manages || delegates) && { memberId: seat.id }),
        ...(delegates && seat.role !== "qa" && { delegation: toDelegation(seat) }),
      })),
      ...(central.version !== undefined && {
        manage: { version: central.version, nextStatuses: nextStatuses(central.status) },
      }),
    };
  }

  async listClientOptions(q: string): Promise<ProjectClientOptions> {
    const search = (condition: string, columns: string, limit: number) =>
      this.db
        .prepare(
          `SELECT c.id, c.code, c.business_name AS businessName, c.member_id IS NOT NULL AS hasMember
             ${columns}
           FROM clients c WHERE ${condition}
             AND (?1 = '' OR instr(lower(c.business_name), lower(?1)) > 0
               OR instr(lower(c.code), lower(?1)) > 0)
           ORDER BY c.business_name COLLATE NOCASE, c.id LIMIT ?2`,
        )
        .bind(q, limit);
    const [ready, waiting] = await this.db.batch<Record<string, unknown>>([
      search(READY_FOR_ASSESSMENT, "", OPTION_LIMIT),
      search(NOT_YET_QUALIFIED, ", c.qualification AS reason", NOT_READY_LIMIT),
    ]);
    const read = <Option>(found: typeof ready) =>
      (found?.results ?? []).map((row) => ({ ...row, hasMember: row.hasMember === 1 })) as Option[];
    return { clients: read(ready), notReady: read(waiting) };
  }

  async listCandidates({
    role,
    q,
    expertise,
    province,
  }: ProjectMemberOptionsQuery): Promise<ProjectMemberOptions> {
    const matches = `(?1 = '' OR instr(lower(u.full_name), lower(?1)) > 0)
      AND (?3 = '' OR ${hasExpertise("?3")}) AND (?4 = '' OR ${servesProvince("?4")})
      ORDER BY u.full_name COLLATE NOCASE, u.id LIMIT ?2`;
    const search = (select: string, limit: number) =>
      this.db.prepare(`${select} AND ${matches}`).bind(q, limit, expertise, province);
    const [ready, waiting] = await this.db.batch<Record<string, unknown>>([
      search(
        `SELECT u.id AS userId, u.full_name AS name, ${ORIGIN} AS origin FROM users u
         WHERE ${eligibleFor(role)}`,
        OPTION_LIMIT,
      ),
      // QA dipilih dari peran sistemnya, bukan dari profil konsultan.
      ...(role === "qa"
        ? []
        : [
            search(
              `SELECT k.id AS consultantId, u.full_name AS name, ${UNASSIGNABLE_REASON} AS reason
               FROM consultants k JOIN users u ON u.id = k.user_id
               WHERE ${UNASSIGNABLE_CONSULTANT}`,
              NOT_READY_LIMIT,
            ),
          ]),
    ]);
    return {
      data: (ready?.results ?? []) as ProjectMemberOptions["data"],
      notReady: (waiting?.results ?? []) as ProjectMemberOptions["notReady"],
    };
  }
}
