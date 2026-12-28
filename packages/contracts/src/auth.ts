import { z } from "zod";
import { realmSchema } from "./realm";

export const loginOptionsSchema = z.object({
  data: z.object({
    google: z.boolean(),
    /** Akun contoh, hanya terisi di komputer lokal. */
    localUsers: z.array(z.object({ id: z.string(), name: z.string() })),
  }),
});
export type LoginOptions = z.infer<typeof loginOptionsSchema>["data"];

export const localLoginSchema = z.strictObject({ userId: z.string().min(1) });

/** Alasan login ditolak, dikirim ke halaman login lewat `/app/masuk?gagal=...`. */
export const loginFailureSchema = z.enum([
  "belum-terdaftar",
  "akun-nonaktif",
  "akun-google-berbeda",
  /** Sengaja umum: tidak menyebut bahwa ada akun lain. */
  "perlu-diperiksa",
  "dibatalkan",
  "gangguan",
  "belum-disiapkan",
]);
export type LoginFailure = z.infer<typeof loginFailureSchema>;

/** Pintu masuk, dikirim ke `GET /auth/google/start`. Tanpa `door` berarti internal. */
export const loginStartQuerySchema = z.object({ door: realmSchema.default("internal") });

/** Alasan di pintu internal sesudah pintu member ada: `/app/masuk?gagal=...`. */
export const internalDoorFailureSchema = z.enum([...loginFailureSchema.options, "salah-pintu"]);
export type InternalDoorFailure = z.infer<typeof internalDoorFailureSchema>;

/** Alasan di pintu member: `/portal/masuk?gagal=...`. */
export const memberDoorFailureSchema = z.enum([
  ...internalDoorFailureSchema.options,
  "pendaftaran-ditutup",
  "email-tidak-didukung",
]);
export type MemberDoorFailure = z.infer<typeof memberDoorFailureSchema>;
