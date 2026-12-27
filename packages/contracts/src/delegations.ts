import { z } from "zod";
import { clientDetailSchema } from "./clients";
import { visibleText } from "./text";

/**
 * Kelompok data klien yang boleh didelegasikan (Q-50). Keuangan, ringkasan, data sistem, dan catatan
 * tidak ada di sini, jadi tidak bisa diminta maupun dikirim. Database menolak yang sama.
 */
export const delegableGroupSchema = z.enum([
  "identity",
  "business",
  "staffing",
  "operations",
  "performance",
]);
export type DelegableGroup = z.infer<typeof delegableGroupSchema>;

/**
 * Menetapkan seluruh kelompok yang boleh dibuka satu anggota. Klien, proyek, dan penerimanya tidak
 * pernah diterima dari isian: semuanya dibaca server dari alamat dan keanggotaan.
 */
export const setDelegationSchema = z.strictObject({
  /** Versi proyek, seperti perubahan proyek lain. */
  version: z.number().int().min(1),
  /** Kosong berarti mencabut. */
  groups: z
    .array(delegableGroupSchema)
    .max(delegableGroupSchema.options.length)
    .refine((groups) => new Set(groups).size === groups.length, "Ada pilihan yang berulang."),
  /** Wajib untuk memberi, mengubah, dan mencabut. */
  reason: visibleText(3, 500, "Tulis alasannya."),
});
export type SetDelegation = z.infer<typeof setDelegationSchema>;

/** Delegasi yang sedang berlaku. Hanya untuk pemegang `clients.delegate`. */
export const activeDelegationSchema = z.strictObject({
  groups: z.array(delegableGroupSchema).min(1),
  reason: z.string(),
  grantedOn: z.string(),
});
export type ActiveDelegation = z.infer<typeof activeDelegationSchema>;

/**
 * Data klien yang dibuka lewat delegasi (P6-03). Hanya kelompok yang dicentang, dan minimal satu.
 * Tanpa ID, kode, dan nama usaha: yang bukan kelompok delegasi ditolak skemanya (Q-57).
 */
export const delegatedClientSchema = z.strictObject({
  groups: z
    .strictObject({
      identity: clientDetailSchema.shape.groups.shape.identity,
      business: clientDetailSchema.shape.groups.shape.business,
      staffing: clientDetailSchema.shape.groups.shape.staffing,
      operations: clientDetailSchema.shape.groups.shape.operations,
      performance: clientDetailSchema.shape.groups.shape.performance,
    })
    .refine((groups) => Object.keys(groups).length > 0, "Tidak ada kelompok yang dibagikan."),
});
export type DelegatedClient = z.infer<typeof delegatedClientSchema>;
export const delegatedClientResponseSchema = z.object({ data: delegatedClientSchema });
