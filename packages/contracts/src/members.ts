import { z } from "zod";
import { listQuerySchema, pageSchema } from "./list";
import { phoneE164Schema } from "./phone";
import { cityCodeSchema, provinceCodeSchema } from "./regions";
import { HIDDEN, HIDDEN_IN_PARAGRAPH, HIDDEN_MESSAGE, visibleText } from "./text";

/**
 * Teks persetujuan pendaftaran menurut versinya. Teks lama tidak diubah, karena persetujuan yang
 * tersimpan hanya menyebut versinya; perubahan sekecil apa pun butuh versi baru.
 *
 * `pilot-1` hanya untuk uji coba terbatas di balik WAF, dan berlaku sesudah disetujui pemilik proyek.
 * Teks untuk pendaftaran umum tetap menunggu Q-36.
 */
export const memberConsentTexts: readonly { version: string; body: string }[] = [
  {
    version: "pilot-1",
    body: `Persetujuan pemrosesan data pribadi
Uji coba terbatas Member CORe ISEC Consulting

Data yang kami simpan
- Nama, email, dan ID akun Google Anda.
- Nomor WhatsApp, lokasi, dan informasi usaha yang Anda isi di portal.
- Isian pengajuan konsultasi Anda, termasuk informasi keuangan dan akad bila Anda mengisinya.
- Waktu masuk, jenis browser dan perangkat, serta catatan aktivitas akun.

Untuk apa
Membuat dan mengamankan akun Anda, menghubungi Anda, menilai kebutuhan usaha Anda, dan memperbaiki aplikasi selama uji coba. Data Anda tidak dijual dan tidak dipakai untuk iklan pihak lain.

Siapa yang bisa melihat
Staf CORe ISEC Consulting menurut perannya. Pengelola teknis bisa membuka database untuk pemeliharaan dan untuk mengerjakan permintaan Anda. Member lain tidak bisa melihat data Anda di aplikasi.

Tempat dan masa simpan
Data disimpan di layanan Cloudflare, yang dapat berada di luar Indonesia. Masuk ke aplikasi memakai Google, dan pemeriksaan keamanan formulir memakai Cloudflare Turnstile. Kami juga membuat salinan cadangan.
Kami belum menetapkan berapa lama data dan salinan cadangan disimpan, dan belum ada penghapusan otomatis. Keduanya disimpan sampai kami menghapusnya secara manual, atas permintaan Anda atau keputusan kami.

Hak Anda
Ikut serta bersifat sukarela. Anda bisa melihat dan memperbaiki profil Anda di portal. Untuk menarik persetujuan ini, atau meminta data lain diperbaiki atau dihapus, hubungi pihak CORe ISEC Consulting yang mengundang Anda ke uji coba ini. Permintaan dikerjakan secara manual oleh tim kami.

Bila persetujuan ditarik, akun Anda dinonaktifkan dan Anda dikeluarkan dari semua perangkat. Akun itu tidak bisa diaktifkan lagi tanpa persetujuan baru dari Anda. Data yang sudah tersimpan tidak terhapus kecuali Anda juga memintanya.

Bila Anda meminta penghapusan, identitas, kontak, profil usaha, dan isian pengajuan Anda dihapus atau diganti sehingga tidak lagi menunjukkan Anda. Yang tetap disimpan: bukti persetujuan, catatan aktivitas, dan riwayat layanan, tanpa nama dan kontak Anda. Salinan cadangan yang sudah dibuat masih bisa memuat data lama sampai salinan itu kami hapus.

Saran
Selama uji coba, jangan mengisi nomor identitas, nomor rekening, atau kata sandi.`,
  },
];

export const memberNameSchema = visibleText(2, 120, "Isi nama lengkap Anda.");
export const memberEmailSchema = z
  .string()
  .trim()
  .max(254)
  .pipe(z.email("Tulis alamat email yang benar."));

/** Tujuan challenge Turnstile. Token untuk satu tujuan ditolak di tujuan lainnya. */
export const TURNSTILE_ACTIONS = {
  signUp: "member-registration",
  openGate: "registration-gate-open",
} as const;
export type TurnstileAction = (typeof TURNSTILE_ACTIONS)[keyof typeof TURNSTILE_ACTIONS];

/** Isi formulir. Hanya ada bila pendaftaran terbuka dan bukti dari Google masih sah. */
const registrationForm = z.strictObject({
  /** Terkunci: berasal dari Google dan tidak pernah diterima kembali dari formulir. */
  email: z.string(),
  googleName: memberNameSchema.nullable(),
  consent: z.strictObject({ version: z.string(), body: z.string() }),
  /** Kunci publik widget, dari pengaturan server yang sama dengan gerbangnya. */
  turnstileSiteKey: z.string().min(1),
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

export const manualMemberSchema = z.strictObject({
  name: memberNameSchema,
  email: memberEmailSchema,
});
export type ManualMemberInput = z.infer<typeof manualMemberSchema>;

const registrationPolicyShape = {
  isOpen: z.boolean(),
  consentVersion: z.string().nullable(),
  version: z.number().int().nonnegative(),
};
export const registrationPolicyResponseSchema = z.object({
  data: z.strictObject({
    ...registrationPolicyShape,
    allowedConsentVersions: z.array(z.string()),
    /** Untuk challenge saat membuka. Null bila Turnstile belum diatur; menutup tidak membutuhkannya. */
    turnstileSiteKey: z.string().min(1).nullable(),
  }),
});
export const changeRegistrationPolicySchema = z.discriminatedUnion("isOpen", [
  z.strictObject({ isOpen: z.literal(false), version: z.number().int().positive() }),
  z.strictObject({
    isOpen: z.literal(true),
    version: z.number().int().positive(),
    consentVersion: z.string().min(1).max(50),
    /** Bukti bahwa widget dan secret lingkungan ini berpasangan. */
    turnstileToken: z.string().min(1).max(2048),
  }),
]);
export type ChangeRegistrationPolicy = z.infer<typeof changeRegistrationPolicySchema>;
export const changeRegistrationPolicyResponseSchema = z.object({
  data: z.strictObject(registrationPolicyShape),
});

const districtSchema = visibleText(2, 120, "Isi kecamatan.").nullable();
const optionalBusinessText = (max: number, hidden: RegExp) =>
  z
    .string()
    .trim()
    .max(max, `Maksimal ${max} huruf.`)
    .refine((value) => !hidden.test(value), HIDDEN_MESSAGE)
    .transform((value) => value || null)
    .nullish();

export const updateMemberProfileSchema = z.strictObject({
  name: memberNameSchema,
  phoneE164: phoneE164Schema,
  provinceCode: provinceCodeSchema,
  cityCode: cityCodeSchema,
  districtName: districtSchema,
  businessName: optionalBusinessText(160, HIDDEN),
  businessAddress: optionalBusinessText(500, HIDDEN_IN_PARAGRAPH),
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
    businessName: z.string().nullable(),
    businessAddress: z.string().nullable(),
    version: z.number().int().positive(),
    complete: z.boolean(),
  }),
});
export type MemberProfileData = z.infer<typeof memberProfileResponseSchema>["data"];

const memberFilterId = z.string().max(100).default("");
/** Sama untuk semua peran. Saringan tanggal, `id`, `listKey`, dan urutan lain ditolak. */
export const memberSearchSchema = listQuerySchema.extend({
  province: provinceCodeSchema.or(z.literal("")).default(""),
  sector: memberFilterId,
  status: z.enum(["all", "active", "disabled"]).default("all"),
  /** `createdAt:desc` hanya bagi yang melihat data lengkap. */
  sort: z.enum(["name:asc", "createdAt:desc"]).default("name:asc"),
});
export type MemberSearch = z.infer<typeof memberSearchSchema>;

export const limitedMemberSchema = z.strictObject({
  name: z.string(),
  phoneE164: z.string().nullable(),
  businessName: z.string().nullable(),
  sector: z.string().nullable(),
  city: z.string().nullable(),
  province: z.string().nullable(),
  status: z.enum(["active", "disabled"]),
});
export type LimitedMember = z.infer<typeof limitedMemberSchema>;
export const fullMemberSchema = limitedMemberSchema.extend({
  id: z.string(),
  version: z.number().int().positive(),
  email: z.string(),
  districtName: z.string().nullable(),
  businessAddress: z.string().nullable(),
  /** Tanggal WIB, YYYY-MM-DD. */
  registeredOn: z.iso.date(),
});
export type FullMember = z.infer<typeof fullMemberSchema>;

/** Dua bentuk yang ketat, supaya kolom berlebih ditolak layar, bukan ditampilkan. */
export const memberPageSchema = z.discriminatedUnion("view", [
  pageSchema(fullMemberSchema)
    .extend({ view: z.literal("full") })
    .strict(),
  pageSchema(limitedMemberSchema)
    .extend({ view: z.literal("limited") })
    .strict(),
]);
export type MemberPage = z.infer<typeof memberPageSchema>;

export const memberFilterOptionsResponseSchema = z.object({
  data: z.strictObject({
    sectors: z.array(z.strictObject({ id: z.string(), label: z.string() })),
  }),
});
export type MemberFilterOptions = z.infer<typeof memberFilterOptionsResponseSchema>["data"];

export const memberVersionSchema = z.strictObject({ version: z.number().int().positive() });
export const memberVersionResponseSchema = z.object({
  data: z.strictObject({ id: z.string(), version: z.number().int().positive() }),
});
