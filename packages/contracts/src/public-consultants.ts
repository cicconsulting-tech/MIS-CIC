import { z } from "zod";

/** Batas yang sama dipakai landing. Bila kelak lebih banyak, angka peta harus dihitung server. */
export const PUBLIC_CONSULTANT_LIMIT = 100;
export const PUBLIC_EXPERTISE_LIMIT = 20;

/**
 * Seluruh isi yang boleh tampil ke publik. `strictObject` menolak kolom lain: email, WA, kode, ID
 * akun, dan catatan tidak pernah ikut.
 */
export const publicConsultantSchema = z.strictObject({
  /** Tetap untuk orang yang sama, dan tidak bisa dikembalikan ke ID di database. */
  publicId: z.string().regex(/^[0-9a-f]{32}$/),
  displayName: z.string().min(1).max(120),
  /** Domisili, bukan wilayah tugas. */
  province: z.strictObject({ code: z.string().regex(/^\d{2}$/), name: z.string().min(1) }),
  city: z.string().min(1).optional(),
  expertise: z.array(z.string().min(1)).max(PUBLIC_EXPERTISE_LIMIT),
});
export type PublicConsultant = z.infer<typeof publicConsultantSchema>;

/** `GET /api/v1/public/landing/consultants`. Kosong juga selama publikasi ditutup. */
export const publicConsultantsResponseSchema = z.strictObject({
  data: z.strictObject({
    profiles: z.array(publicConsultantSchema).max(PUBLIC_CONSULTANT_LIMIT),
  }),
});
export type PublicConsultantsResponse = z.infer<typeof publicConsultantsResponseSchema>;
