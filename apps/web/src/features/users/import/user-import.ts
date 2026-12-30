import {
  type ImportableRole,
  USER_IMPORT_COLUMNS,
  type UserImportKey,
  type UserImportRow,
  userImportRowSchema,
} from "@cic/contracts";
import { type ImportDefinition, type ImportPreview, readImport } from "@/lib/import/read-import";

/** Nama peran seperti di layar. Super Admin dan Konsultan sengaja tidak ada. */
const ROLES = new Map<string, ImportableRole>([
  ["manajemen", "management"],
  ["operasional", "operations"],
  ["qa", "qa"],
  ["marketing", "marketing"],
]);
const namesOf = (value: string) =>
  value
    .split(";")
    .map((name) => name.trim().toLowerCase())
    .filter(Boolean);

const definition: ImportDefinition<UserImportRow, UserImportKey> = {
  columns: USER_IMPORT_COLUMNS,
  schema: userImportRowSchema,
  optional: new Set(),
  normalize: (key, value) =>
    key === "roles" ? namesOf(value).map((name) => ROLES.get(name) ?? name) : value,
  issueOf: (key, value) =>
    key === "roles" && namesOf(value).some((name) => !ROLES.has(name))
      ? "Peran yang bisa diimpor: Manajemen, Operasional, QA, Marketing. Pisahkan dengan titik koma."
      : null,
  unique: [{ key: "email", label: "Email", read: (value) => value.toLowerCase() }],
};

export const previewUserImport = (source: string): ImportPreview<UserImportRow> =>
  readImport(source, definition);
