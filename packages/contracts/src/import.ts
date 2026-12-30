import { z } from "zod";
import { REQUEST_MAX_BYTES } from "./request-limits";

/**
 * Kontrak bersama untuk semua impor massal. Berkas dibaca di browser; server menerima potongan baris
 * yang sudah dinormalkan, memeriksa ulang semuanya, dan tidak pernah menyimpan berkasnya.
 */

/** Dikecilkan dari 20 berdasarkan pengukuran CPU lokal (CONSULTANT_MODULE_DESIGN bagian 11). */
export const IMPORT_CHUNK = 10;
export const IMPORT_MAX_BYTES = REQUEST_MAX_BYTES;

export type ImportColumn<Key extends string = string> = { key: Key; header: string };

/**
 * - `ready`: lolos pemeriksaan. Saat menyimpan, berarti belum tersimpan karena baris lain gagal.
 * - `imported`: tersimpan.
 * - `exists`: sudah ada dengan data yang sama; dilewati, jadi berkas yang sama aman dikirim ulang.
 * - `archived`: sama seperti `exists`, tetapi terarsip. Tidak pernah dipulihkan oleh impor.
 */
export const importStatusSchema = z.enum(["ready", "imported", "exists", "archived", "failed"]);
export type ImportStatus = z.infer<typeof importStatusSchema>;

export type ImportRequest<Row> = { dryRun: boolean; rows: Row[] };
export type ImportResult<Key extends string = string> = {
  status: ImportStatus;
  code: string | null;
  issues: { field: Key; message: string }[];
};

/** `dryRun` memeriksa semuanya tanpa menyimpan data; hanya pemeriksaannya yang dicatat. */
export const importRequestSchema = <Row extends z.ZodType>(row: Row) =>
  z.strictObject({ dryRun: z.boolean(), rows: z.array(row).min(1).max(IMPORT_CHUNK) });

/** Hasil per baris, dengan urutan yang sama seperti permintaan. */
export const importResultSchema = <Key extends string>(columns: readonly ImportColumn<Key>[]) =>
  z.strictObject({
    status: importStatusSchema,
    code: z.string().nullable(),
    issues: z.array(
      z.strictObject({ field: z.enum(columns.map(({ key }) => key)), message: z.string() }),
    ),
  });

/** Template kosong: BOM supaya Excel membacanya sebagai UTF-8, lalu satu baris judul. */
export const importTemplate = (columns: readonly ImportColumn[]): string =>
  `\uFEFF${columns.map(({ header }) => header).join(",")}\r\n`;
