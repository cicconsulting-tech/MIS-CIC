import {
  CONSULTANT_IMPORT_COLUMNS,
  type ConsultantImportKey,
  type ConsultantImportRow,
  consultantImportRowSchema,
} from "@cic/contracts";
import {
  type ImportDefinition,
  type ImportPreview,
  phoneIssue,
  readImport,
  regionCode,
} from "@/lib/import/read-import";

const LISTS = new Set<ConsultantImportKey>([
  "expertiseCodes",
  "businessSectorCodes",
  "serviceProvinceCodes",
]);
const GENDERS: Record<string, "male" | "female"> = {
  male: "male",
  "laki-laki": "male",
  l: "male",
  female: "female",
  perempuan: "female",
  p: "female",
};
const { email, phoneE164 } = consultantImportRowSchema.shape;

const definition: ImportDefinition<ConsultantImportRow, ConsultantImportKey> = {
  columns: CONSULTANT_IMPORT_COLUMNS,
  schema: consultantImportRowSchema,
  optional: new Set(["businessSectorCodes", "currentActivity"]),
  // Kode dibuat server dan tidak dipakai ulang, jadi isinya diabaikan.
  ignoredHeaders: new Set(["kode_konsultan"]),
  normalize(key, value) {
    if (LISTS.has(key))
      return value
        .split(";")
        .map((item) => regionCode(item.trim().toLowerCase()))
        .filter(Boolean);
    if (key === "gender") return GENDERS[value.toLowerCase()] ?? value;
    if (key === "cityCode") return regionCode(value);
    if (key === "classOriginCode" || key === "cohortCode") return value.toLowerCase();
    if (key === "currentActivity") return value || null;
    return value;
  },
  issueOf(key, value) {
    if (key === "phoneE164") return phoneIssue(value);
    if (key === "gender" && !(value.toLowerCase() in GENDERS))
      return "Isi laki-laki atau perempuan.";
    if (key === "joinedOn" && !/^\d{4}-\d{2}-\d{2}$/.test(value))
      return "Tulis tanggal sebagai TAHUN-BULAN-HARI, misalnya 2026-01-31.";
    return null;
  },
  unique: [
    { key: "email", label: "Email", read: (value) => email.safeParse(value).data?.toLowerCase() },
    { key: "phoneE164", label: "WA", read: (value) => phoneE164.safeParse(value).data },
  ],
};

export const previewConsultantImport = (source: string): ImportPreview<ConsultantImportRow> =>
  readImport(source, definition);
