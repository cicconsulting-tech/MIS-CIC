import { z } from "zod";

/** Isi satu halaman jawaban. Landing membaca semua halaman, jadi tidak ada yang terpotong. */
export const PUBLIC_CONSULTANT_PAGE_SIZE = 200;
/**
 * Paling banyak 2.000 konsultan; lebih dari itu landing menampilkan galat, bukan daftar terpotong.
 * Sengaja kecil, karena setiap nomor halaman yang diterima bisa dipakai membebani database.
 */
export const PUBLIC_CONSULTANT_MAX_PAGE = 10;
/** Batas per kelompok, sama dengan batas di formulir konsultan. */
export const PUBLIC_OPTION_LIMIT = 20;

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
  /** Tampil sebagai "Spesialisasi". */
  expertise: z.array(z.string().min(1)).max(PUBLIC_OPTION_LIMIT),
  /**
   * Tampil sebagai "Bidang Industri". Berasal dari isian Bidang keahlian, yang hanya bisa dipilih
   * dari daftar Bidang usaha; bukan teks bebas.
   */
  industries: z.array(z.string().min(1)).max(PUBLIC_OPTION_LIMIT),
});
export type PublicConsultant = z.infer<typeof publicConsultantSchema>;

export const publicConsultantsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(PUBLIC_CONSULTANT_MAX_PAGE).default(1),
});

/** `GET /api/v1/public/landing/consultants?page=1`. Kosong juga selama publikasi ditutup. */
export const publicConsultantsResponseSchema = z.strictObject({
  data: z.strictObject({
    profiles: z.array(publicConsultantSchema).max(PUBLIC_CONSULTANT_PAGE_SIZE),
    /** Halaman berikutnya, atau `null` bila ini yang terakhir. */
    nextPage: z.int().min(2).max(PUBLIC_CONSULTANT_MAX_PAGE).nullable(),
  }),
});
export type PublicConsultantsResponse = z.infer<typeof publicConsultantsResponseSchema>;
