import { z } from "zod";
import { phoneE164Schema } from "./phone";
import { cityCodeSchema, citySchema, provinceCodeSchema, provinceSchema } from "./regions";
import { visibleText } from "./text";

/**
 * Teks persetujuan pendaftaran menurut versinya. Teks lama tidak diubah, karena persetujuan yang
 * tersimpan hanya menyebut versinya. Kosong sampai Q-36 dijawab, jadi pendaftaran tidak bisa dibuka.
 */
export const memberConsentTexts: readonly { version: string; body: string }[] = [];

/** Kota hanya dikirim untuk provinsi yang diminta. */
export const publicRegistrationQuerySchema = z.strictObject({
  province: provinceCodeSchema.optional(),
});
export type PublicRegistrationQuery = z.infer<typeof publicRegistrationQuerySchema>;

/** Isi formulir. Hanya ada bila pendaftaran terbuka dan bukti dari Google masih sah. */
const registrationForm = z.strictObject({
  /** Terkunci: berasal dari Google dan tidak pernah diterima kembali dari formulir. */
  email: z.string(),
  consent: z.strictObject({ version: z.string(), body: z.string() }),
  sectors: z.array(z.strictObject({ id: z.string(), label: z.string() })),
  provinces: z.array(provinceSchema),
  cities: z.array(citySchema),
});
export const publicRegistrationResponseSchema = z.object({
  data: z.discriminatedUnion("isOpen", [
    z.strictObject({ isOpen: z.literal(false) }),
    z.strictObject({ isOpen: z.literal(true), form: registrationForm.optional() }),
  ]),
});
export type PublicRegistration = z.infer<typeof publicRegistrationResponseSchema>["data"];

/**
 * Isian pendaftaran. `strictObject`: email, peran, realm, status, dan ID yang dikirim dari luar
 * ditolak. Email dan ID Google hanya dibaca dari bukti di server.
 */
export const registerMemberSchema = z.strictObject({
  name: visibleText(2, 120, "Isi nama Anda."),
  phoneE164: phoneE164Schema,
  cityCode: cityCodeSchema,
  districtName: visibleText(2, 120, "Isi kecamatan."),
  businessName: visibleText(2, 160, "Isi nama usaha."),
  businessSectorOptionId: z.string().min(1, "Pilih jenis bisnis.").max(100),
  /** Boleh tidak dikirim; tersimpan sebagai `null`. Bila diisi, tetap diperiksa. */
  businessAddress: visibleText(2, 500, "Isi alamat usaha.").nullable().default(null),
  consentVersion: z.string().min(1).max(50),
  consent: z.literal(true, "Setujui dulu pemrosesan data Anda."),
  turnstileToken: z.string().min(1, "Selesaikan pemeriksaan keamanan.").max(2048),
});
export type RegisterMember = z.infer<typeof registerMemberSchema>;
export const registerMemberResponseSchema = z.object({ data: z.strictObject({ id: z.string() }) });
