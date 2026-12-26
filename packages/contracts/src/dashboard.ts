import { z } from "zod";
import { clientStageKeySchema } from "./client-stages";

/** Follow up milik pengguna yang disebut satu per satu. Jumlah sebenarnya ada di `total`. */
export const DASHBOARD_FOLLOW_UP_LIMIT = 10;

const count = z.number().int().min(0);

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
export const dashboardConsultantsSchema = z.strictObject({ total: count, available: count });
export type DashboardConsultants = z.infer<typeof dashboardConsultantsSchema>;

/** Bagian yang tidak boleh dilihat pengguna ini tidak ada, bukan nol atau null. */
export const dashboardSummarySchema = z.strictObject({
  /** Hari ini menurut server, WIB. */
  today: z.string(),
  clients: dashboardClientsSchema.optional(),
  consultants: dashboardConsultantsSchema.optional(),
});
export type DashboardSummary = z.infer<typeof dashboardSummarySchema>;
export const dashboardSummaryResponseSchema = z.object({ data: dashboardSummarySchema });
