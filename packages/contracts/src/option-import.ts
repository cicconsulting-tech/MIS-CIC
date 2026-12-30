import { z } from "zod";
import {
  type ImportRequest,
  type ImportResult,
  importRequestSchema,
  importResultSchema,
} from "./import";
import { createOptionSchema, optionSetSchema } from "./master-data";

/** Kode tidak ada di template: dibuat server dari namanya, sama seperti lewat layar. */
export const OPTION_IMPORT_COLUMNS = [
  { key: "set", header: "kelompok" },
  { key: "label", header: "nama_pilihan" },
] as const;
export type OptionImportKey = (typeof OPTION_IMPORT_COLUMNS)[number]["key"];

export const optionImportRowSchema = z.strictObject({
  set: optionSetSchema,
  label: createOptionSchema.shape.label,
}) satisfies z.ZodType<Record<OptionImportKey, unknown>>;
export type OptionImportRow = z.infer<typeof optionImportRowSchema>;

export const optionImportRequestSchema = importRequestSchema(optionImportRowSchema);
export type OptionImportRequest = ImportRequest<OptionImportRow>;
/** `code` berisi kode pilihannya, untuk dipakai di berkas impor lain. */
export type OptionImportResult = ImportResult<OptionImportKey>;
export const optionImportResponseSchema = z.strictObject({
  data: z.array(importResultSchema(OPTION_IMPORT_COLUMNS)),
});
