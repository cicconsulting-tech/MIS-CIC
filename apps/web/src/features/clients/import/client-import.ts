import {
  CLIENT_IMPORT_COLUMNS,
  type ClientImportKey,
  type ClientImportRow,
  clientImportRowSchema,
} from "@cic/contracts";
import {
  type ImportDefinition,
  type ImportPreview,
  phoneIssue,
  readImport,
  regionCode,
} from "@/lib/import/read-import";

const REQUIRED = new Set<ClientImportKey>(["businessName", "ownerName", "ownerPhoneE164"]);
const APPROVAL = new Map([
  ["", false],
  ["tidak", false],
  ["ya", true],
]);

const definition: ImportDefinition<ClientImportRow, ClientImportKey> = {
  columns: CLIENT_IMPORT_COLUMNS,
  schema: clientImportRowSchema,
  optional: new Set(
    CLIENT_IMPORT_COLUMNS.map(({ key }) => key).filter((key) => !REQUIRED.has(key)),
  ),
  normalize(key, value) {
    if (REQUIRED.has(key)) return value;
    if (key === "allowSamePhone") return APPROVAL.get(value.toLowerCase()) ?? value;
    if (!value) return null;
    if (key === "employeeCount" || key === "branchCount")
      return /^\d+$/.test(value) ? Number(value) : value;
    if (key === "cityCode") return regionCode(value);
    if (key === "originStage") {
      const stage = value.toLowerCase().replace(/[\s-]+/g, "_");
      return stage === "lead_masuk" ? "lead_in" : stage;
    }
    return key === "ownerPosition" ? value : value.toLowerCase();
  },
  issueOf(key, value) {
    if (key === "ownerPhoneE164") return phoneIssue(value);
    if (key === "allowSamePhone" && !APPROVAL.has(value.toLowerCase()))
      return 'Isi "ya", atau kosongkan.';
    if ((key === "employeeCount" || key === "branchCount") && !/^\d+$/.test(value))
      return "Isi bilangan bulat tanpa titik atau koma.";
    return null;
  },
  // Satu nomor WA boleh dipakai beberapa usaha, jadi pengulangannya diperiksa server.
  unique: [],
};

export const previewClientImport = (source: string): ImportPreview<ClientImportRow> =>
  readImport(source, definition);
