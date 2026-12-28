import { z } from "zod";
import { phoneE164Schema } from "./phone";
import { cityCodeSchema, provinceCodeSchema } from "./regions";
import { visibleText } from "./text";

/**
 * Teks persetujuan pendaftaran menurut versinya. Teks lama tidak diubah, karena persetujuan yang
 * tersimpan hanya menyebut versinya. Kosong sampai Q-36 dijawab, jadi pendaftaran tidak bisa dibuka.
 */
export const memberConsentTexts: readonly { version: string; body: string }[] = [];

export const memberNameSchema = visibleText(2, 120, "Isi nama lengkap Anda.");

/** Isi formulir. Hanya ada bila pendaftaran terbuka dan bukti dari Google masih sah. */
const registrationForm = z.strictObject({
  /** Terkunci: berasal dari Google dan tidak pernah diterima kembali dari formulir. */
  email: z.string(),
  googleName: memberNameSchema.nullable(),
  consent: z.strictObject({ version: z.string(), body: z.string() }),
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
  name: memberNameSchema.optional(),
  consentVersion: z.string().min(1).max(50),
  consent: z.literal(true, "Setujui dulu pemrosesan data Anda."),
  turnstileToken: z.string().min(1, "Selesaikan pemeriksaan keamanan.").max(2048),
});
export type RegisterMember = z.infer<typeof registerMemberSchema>;
export const registerMemberResponseSchema = z.object({ data: z.strictObject({ id: z.string() }) });

const districtSchema = visibleText(2, 120, "Isi kecamatan.").nullable();
export const updateMemberProfileSchema = z.strictObject({
  name: memberNameSchema,
  phoneE164: phoneE164Schema,
  provinceCode: provinceCodeSchema,
  cityCode: cityCodeSchema,
  districtName: districtSchema,
  version: z.number().int().positive(),
});
export type UpdateMemberProfile = z.infer<typeof updateMemberProfileSchema>;

export const memberProfileResponseSchema = z.object({
  data: z.strictObject({
    id: z.string(),
    name: z.string(),
    email: z.string(),
    phoneE164: z.string().nullable(),
    provinceCode: provinceCodeSchema.nullable(),
    cityCode: cityCodeSchema.nullable(),
    districtName: z.string().nullable(),
    version: z.number().int().positive(),
    complete: z.boolean(),
  }),
});
export type MemberProfileData = z.infer<typeof memberProfileResponseSchema>["data"];
