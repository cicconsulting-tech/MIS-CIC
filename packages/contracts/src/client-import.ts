import { z } from "zod";
import { clientStageKeySchema } from "./client-stages";
import { createClientSchema } from "./clients";
import {
  type ImportRequest,
  type ImportResult,
  importRequestSchema,
  importResultSchema,
} from "./import";

/**
 * Kolom template impor klien. Data keuangan, SDM, operasional, dan kinerja sengaja tidak ada; isinya
 * dilengkapi lewat rincian klien oleh yang berhak.
 */
export const CLIENT_IMPORT_COLUMNS = [
  { key: "businessName", header: "nama_usaha" },
  { key: "ownerName", header: "nama_pemilik" },
  { key: "ownerPhoneE164", header: "wa_pemilik" },
  { key: "ownerPosition", header: "jabatan_pemilik" },
  { key: "sectorCode", header: "kode_bidang_usaha" },
  { key: "ownershipCode", header: "kode_kepemilikan" },
  { key: "legalFormCode", header: "kode_bentuk_usaha" },
  { key: "businessAgeCode", header: "kode_lama_usaha" },
  { key: "cityCode", header: "kode_kota" },
  { key: "employeeCount", header: "jumlah_karyawan" },
  { key: "branchCount", header: "jumlah_cabang" },
  { key: "sourceCode", header: "kode_sumber" },
  { key: "originStage", header: "tahap_asal" },
  { key: "allowSamePhone", header: "wa_sama_disetujui" },
] as const;
export type ClientImportKey = (typeof CLIENT_IMPORT_COLUMNS)[number]["key"];

const code = z.string().min(1).max(100, "Kode terlalu panjang.").nullable();
const { shape } = createClientSchema;

/** Satu baris yang sudah dinormalkan. Batas isiannya sama dengan formulir klien. */
export const clientImportRowSchema = z.strictObject({
  businessName: shape.businessName,
  ownerName: shape.ownerName,
  ownerPhoneE164: shape.ownerPhoneE164,
  ownerPosition: shape.ownerPosition.unwrap(),
  sectorCode: code,
  ownershipCode: code,
  legalFormCode: code,
  businessAgeCode: code,
  cityCode: shape.cityCode.unwrap(),
  employeeCount: shape.employeeCount.unwrap(),
  branchCount: shape.branchCount.unwrap(),
  sourceCode: code,
  /**
   * Tahap klien di catatan lama. Klien baru selalu mulai di Lead masuk, jadi tahap lain ditolak
   * sampai cara memindahkan klien historis diputuskan.
   */
  originStage: clientStageKeySchema.nullable(),
  /** Usaha ini memang berbeda dari klien lain yang memakai nomor WA yang sama. */
  allowSamePhone: z.boolean(),
}) satisfies z.ZodType<Record<ClientImportKey, unknown>>;
export type ClientImportRow = z.infer<typeof clientImportRowSchema>;

export const clientImportRequestSchema = importRequestSchema(clientImportRowSchema);
export type ClientImportRequest = ImportRequest<ClientImportRow>;
export type ClientImportResult = ImportResult<ClientImportKey>;
export const clientImportResponseSchema = z.strictObject({
  data: z.array(importResultSchema(CLIENT_IMPORT_COLUMNS)),
});
