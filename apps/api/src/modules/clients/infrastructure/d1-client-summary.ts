import {
  type AgendaFollowUp,
  DASHBOARD_AGENDA_LIMITS,
  DASHBOARD_FOLLOW_UP_LIMIT,
  type DashboardFollowUp,
} from "@cic/contracts";
import type { ClientSummaryReader } from "../application/ports";
import type { StageKey } from "../domain/stages";
import { IS_ACTIVE } from "./d1-client-follow-ups";
import { NEVER_FOLLOWED_UP, NEW_SINCE, OVERDUE, REACHED, TOTALS } from "./d1-crm-board";

/**
 * ?1 PIC, ?2 tanggal WIB. Klien yang berhenti tidak punya follow up aktif (migration 0010), jadi
 * tidak perlu disaring lagi. `INDEXED BY` menjaga supaya yang dibaca hanya milik PIC ini, bukan
 * semua yang jatuh tempo.
 */
const MINE = `client_followups f INDEXED BY ix_followups_open
  JOIN clients c ON c.id = f.client_id JOIN crm_stages s ON s.id = c.crm_stage_id
  WHERE f.pic_user_id = ?1 AND ${IS_ACTIVE}`;

export const mineCountSql = `SELECT COUNT(*) FILTER (WHERE f.due_on = ?2) AS today,
    COUNT(*) FILTER (WHERE f.due_on < ?2) AS overdue
  FROM client_followups f INDEXED BY ix_followups_open
  WHERE f.pic_user_id = ?1 AND ${IS_ACTIVE} AND f.due_on <= ?2`;

export const mineSql = (compare: "=" | "<") => `SELECT f.client_id AS clientId, c.code,
    c.business_name AS businessName, s.label AS stage, f.due_on AS dueOn
  FROM ${MINE} AND f.due_on ${compare} ?2
  ORDER BY f.due_on, f.rowid LIMIT ${DASHBOARD_FOLLOW_UP_LIMIT}`;

const AGENDA = `client_followups f INDEXED BY ix_followups_due WHERE ${IS_ACTIVE}`;
/** ?1 hari ini, ?2 hari terakhir. Yang terlambat dihitung `OVERDUE`. */
export const agendaCountSql = `SELECT COUNT(*) FILTER (WHERE f.due_on = ?1) AS today,
    COUNT(*) FILTER (WHERE f.due_on > ?1) AS upcoming
  FROM ${AGENDA} AND f.due_on BETWEEN ?1 AND ?2`;

const AGENDA_DATES = {
  overdue: "f.due_on < ?",
  today: "f.due_on = ?",
  upcoming: "f.due_on > ? AND f.due_on <= ?",
} as const;
type AgendaGroup = keyof typeof AGENDA_DATES;
/** Berhenti di batasnya lewat index tanggal, jadi nama hanya dibaca untuk yang tampil. */
export const agendaSql = (group: AgendaGroup) => `SELECT f.id, f.due_on AS dueOn,
    f.client_id AS clientId,
    (SELECT business_name FROM clients WHERE id = f.client_id) AS businessName,
    (SELECT full_name FROM users WHERE id = f.pic_user_id) AS pic
  FROM ${AGENDA} AND ${AGENDA_DATES[group]}
  ORDER BY f.due_on, f.rowid LIMIT ${DASHBOARD_AGENDA_LIMITS[group]}`;

/** Hitungannya memakai query papan CRM, supaya kedua layar tidak pernah berbeda. */
export class D1ClientSummary implements ClientSummaryReader {
  constructor(private readonly db: D1Database) {}

  async load({ newSince, today, until, followUpsOf }: Parameters<ClientSummaryReader["load"]>[0]) {
    const [
      totals,
      reached,
      added,
      never,
      overdue,
      mine,
      dueToday,
      late,
      agenda,
      agendaOverdue,
      agendaToday,
      agendaUpcoming,
    ] = await this.db.batch<Record<string, unknown>>([
      this.db.prepare(TOTALS),
      this.db.prepare(REACHED),
      this.db.prepare(NEW_SINCE).bind(newSince),
      ...(followUpsOf === null
        ? []
        : [
            this.db.prepare(NEVER_FOLLOWED_UP),
            this.db.prepare(OVERDUE).bind(today),
            this.db.prepare(mineCountSql).bind(followUpsOf, today),
            this.db.prepare(mineSql("=")).bind(followUpsOf, today),
            this.db.prepare(mineSql("<")).bind(followUpsOf, today),
            this.db.prepare(agendaCountSql).bind(today, until),
            this.db.prepare(agendaSql("overdue")).bind(today),
            this.db.prepare(agendaSql("today")).bind(today),
            this.db.prepare(agendaSql("upcoming")).bind(today, until),
          ]),
    ]);
    const numberOf = (result: typeof totals, column = "n") =>
      Number(result?.results[0]?.[column] ?? 0);
    const listOf = (result: typeof totals, total: number) => ({
      total,
      items: (result?.results ?? []) as DashboardFollowUp[],
    });
    const agendaOf = (result: typeof totals, total: number) => ({
      total,
      items: ((result?.results ?? []) as Omit<AgendaFollowUp, "kind">[]).map((item) => ({
        kind: "follow_up" as const,
        ...item,
      })),
    });
    const stages = (
      (totals?.results ?? []) as { key: StageKey; label: string; total: number }[]
    ).map(({ key, label, total }) => ({ key, label, total }));
    const clients = {
      newThisWeek: numberOf(added),
      agreement: {
        reached: numberOf(reached),
        total: stages.reduce((sum, { total }) => sum + total, 0),
      },
      stages,
    };
    if (followUpsOf === null) return { clients };
    return {
      clients: {
        ...clients,
        followUps: {
          never: numberOf(never),
          overdue: numberOf(overdue),
          mine: {
            today: listOf(dueToday, numberOf(mine, "today")),
            overdue: listOf(late, numberOf(mine, "overdue")),
          },
        },
      },
      agenda: {
        until,
        overdue: agendaOf(agendaOverdue, numberOf(overdue)),
        today: agendaOf(agendaToday, numberOf(agenda, "today")),
        upcoming: agendaOf(agendaUpcoming, numberOf(agenda, "upcoming")),
      },
    };
  }
}
