import {
  OPTION_IMPORT_COLUMNS,
  type OptionImportKey,
  type OptionImportRow,
  optionImportRowSchema,
  optionSetSchema,
} from "@cic/contracts";
import { type ImportDefinition, type ImportPreview, readImport } from "@/lib/import/read-import";
import { setLabels } from "../set-labels";

/** Kelompok boleh ditulis dengan nama di layar, misalnya "Bidang usaha", atau kuncinya. */
const SETS = new Map(
  optionSetSchema.options.flatMap((set) => [
    [set, set],
    [setLabels[set].toLowerCase(), set],
  ]),
);

const definition: ImportDefinition<OptionImportRow, OptionImportKey> = {
  columns: OPTION_IMPORT_COLUMNS,
  schema: optionImportRowSchema,
  optional: new Set(),
  normalize: (key, value) => (key === "set" ? (SETS.get(value.toLowerCase()) ?? value) : value),
  issueOf: (key, value) =>
    key === "set" && !SETS.has(value.toLowerCase())
      ? "Kelompok tidak dikenal. Tulis seperti di layar Kategori & Pilihan."
      : null,
  // Nama yang sama boleh ada di dua kelompok, jadi pengulangannya diperiksa server.
  unique: [],
};

export const previewOptionImport = (source: string): ImportPreview<OptionImportRow> =>
  readImport(source, definition);
