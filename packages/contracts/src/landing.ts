import { z } from "zod";

const text = (name: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `${name} wajib diisi.`)
    .max(max, `${name} paling banyak ${max} huruf.`)
    .regex(/^[^\p{Cc}]*$/u, `${name} ditulis dalam satu baris.`);

/** Teks bagian utama halaman depan. Teks biasa: tidak pernah dibaca sebagai HTML. */
export const landingHeroSchema = z.strictObject({
  label: text("Label kecil", 60),
  title: text("Judul", 80),
  /** Penutup judul, tampil berwarna. */
  highlight: text("Penutup judul", 60),
  lead: text("Kalimat pembuka", 320),
  primaryLabel: text("Teks tombol", 40),
});
export type LandingHeroText = z.infer<typeof landingHeroSchema>;

/** `hero` kosong berarti belum pernah diatur: halaman depan memakai teks bawaannya. */
export const publicLandingResponseSchema = z.strictObject({
  data: z.strictObject({ hero: landingHeroSchema.nullable() }),
});
export type PublicLanding = z.infer<typeof publicLandingResponseSchema>["data"];

export const landingSettingsSchema = z.strictObject({
  hero: landingHeroSchema.nullable(),
  version: z.number().int().min(1),
  /** Kosong selama belum pernah diubah. */
  lastChange: z.strictObject({ at: z.iso.datetime(), by: z.string() }).nullable(),
});
export type LandingSettings = z.infer<typeof landingSettingsSchema>;
export const landingSettingsResponseSchema = z.strictObject({ data: landingSettingsSchema });

export const updateLandingSchema = z.strictObject({
  hero: landingHeroSchema,
  version: z.number().int().min(1),
});
export type UpdateLanding = z.infer<typeof updateLandingSchema>;
