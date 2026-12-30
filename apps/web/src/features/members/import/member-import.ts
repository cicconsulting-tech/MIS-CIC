import {
  MEMBER_IMPORT_COLUMNS,
  type MemberImportKey,
  type MemberImportRow,
  memberImportRowSchema,
} from "@cic/contracts";
import { type ImportDefinition, type ImportPreview, readImport } from "@/lib/import/read-import";

const definition: ImportDefinition<MemberImportRow, MemberImportKey> = {
  columns: MEMBER_IMPORT_COLUMNS,
  schema: memberImportRowSchema,
  optional: new Set(),
  normalize: (_, value) => value,
  unique: [{ key: "email", label: "Email", read: (value) => value.toLowerCase() }],
};

export const previewMemberImport = (source: string): ImportPreview<MemberImportRow> =>
  readImport(source, definition);
