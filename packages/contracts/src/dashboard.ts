import { z } from "zod";
import { clientStageKeySchema } from "./client-stages";

/** Follow up milik pengguna yang disebut satu per satu. Jumlah sebenarnya ada di `total`. */
export const DASHBOARD_FOLLOW_UP_LIMIT = 10;

/** Agenda dibaca sampai sekian hari sesudah hari ini. */
export const DASHBOARD_AGENDA_DAYS = 10;
/** Yang disebut satu per satu. Jumlah sebenarnya ada di `total`. */
export const DASHBOARD_AGENDA_LIMITS = { overdue: 5, today: 10, upcoming: 10 } as const;
/** Expertise yang disebut; layar menggabungkan yang kecil. */
export const DASHBOARD_EXPERTISE_LIMIT = 50;

const count = z.number().int().min(0);

/** Follow up klien, dari semua PIC. */
export const agendaFollowUpSchema = z.strictObject({
  kind: z.literal("follow_up"),
  id: z.string(),
  /** Tanggal WIB. */
  dueOn: z.string(),
  clientId: z.string(),
  businessName: z.string(),
  pic: z.string(),
});
export type AgendaFollowUp = z.infer<typeof agendaFollowUpSchema>;

/**
 * Satu kegiatan. Sumber lain, misalnya rapat, menambah anggotanya di sini bersama fiturnya; jenis
 * yang belum ada sumbernya tidak disebut.
 */
export const agendaItemSchema = z.discriminatedUnion("kind", [agendaFollowUpSchema]);
export type AgendaItem = z.infer<typeof agendaItemSchema>;

const agendaGroup = (limit: number) =>
  z.strictObject({ total: count, items: z.array(agendaItemSchema).max(limit) });

/** Setiap kelompok berurut dari tanggal terlama. */
export const dashboardAgendaSchema = z.strictObject({
  /** Tanggal WIB terakhir yang termasuk `upcoming`. */
  until: z.string(),
  overdue: agendaGroup(DASHBOARD_AGENDA_LIMITS.overdue),
  today: agendaGroup(DASHBOARD_AGENDA_LIMITS.today),
  upcoming: agendaGroup(DASHBOARD_AGENDA_LIMITS.upcoming),
});
export type DashboardAgenda = z.infer<typeof dashboardAgendaSchema>;

export const dashboardFollowUpSchema = z.strictObject({
  clientId: z.string(),
  code: z.string(),
  businessName: z.string(),
  stage: z.string(),
  /** Tanggal WIB. */
  dueOn: z.string(),
});
export type DashboardFollowUp = z.infer<typeof dashboardFollowUpSchema>;

/** Jatuh tempo paling lama lebih dulu. */
export const dashboardFollowUpListSchema = z.strictObject({
  total: count,
  items: z.array(dashboardFollowUpSchema).max(DASHBOARD_FOLLOW_UP_LIMIT),
});
export type DashboardFollowUpList = z.infer<typeof dashboardFollowUpListSchema>;

/** Hitungannya sama dengan papan CRM, tanpa klien terarsip. */
export const dashboardClientsSchema = z.strictObject({
  newThisWeek: count,
  /** Konversi Lead ke Akad (PHASE_4_PLAN 2E). */
  agreement: z.strictObject({ reached: count, total: count }),
  /** Semua tahap menurut urutannya. `isOnBoard` false untuk tahap akhir. */
  stages: z.array(
    z.strictObject({
      key: clientStageKeySchema,
      label: z.string(),
      total: count,
      isOnBoard: z.boolean(),
    }),
  ),
  /** Tidak ada bagi yang tidak boleh melihat catatan klien. */
  followUps: z
    .strictObject({
      /** Semua klien yang sedang berjalan. */
      never: count,
      overdue: count,
      /** Yang PIC-nya pengguna ini. */
      mine: z.strictObject({
        today: dashboardFollowUpListSchema,
        overdue: dashboardFollowUpListSchema,
      }),
    })
    .optional(),
});
export type DashboardClients = z.infer<typeof dashboardClientsSchema>;

/** Tanpa profil terarsip, sama dengan Database Konsultan. */
export const dashboardConsultantsSchema = z.strictObject({
  total: count,
  available: count,
  /** Expertise konsultan yang bersedia, terbanyak lebih dulu. Satu orang bisa punya beberapa. */
  expertise: z
    .array(z.strictObject({ id: z.string(), label: z.string(), total: count }))
    .max(DASHBOARD_EXPERTISE_LIMIT),
});
export type DashboardConsultants = z.infer<typeof dashboardConsultantsSchema>;

/** Bagian yang tidak boleh dilihat pengguna ini tidak ada, bukan nol atau null. */
export const dashboardSummarySchema = z.strictObject({
  /** Hari ini menurut server, WIB. */
  today: z.string(),
  clients: dashboardClientsSchema.optional(),
  /** Hanya kegiatan yang boleh dilihat pengguna ini. */
  agenda: dashboardAgendaSchema.optional(),
  consultants: dashboardConsultantsSchema.optional(),
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export const dashboardSummaryResponseSchema = z.object({ data: dashboardSummarySchema });
