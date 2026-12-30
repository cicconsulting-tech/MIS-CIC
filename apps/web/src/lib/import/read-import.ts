import type { ImportColumn } from "@cic/contracts";
import { unguardFormulas } from "../csv/csv-guard";
import { parseCsv } from "../csv/csv-parser";

/** Batas teknis sementara, supaya berkas yang salah tidak membuat browser berhenti merespons. */
export const MAX_IMPORT_ROWS = 1000;
export const MAX_IMPORT_CHARACTERS = 2_000_000;

export type RowIssue = {
  /** Judul kolom di berkas, atau null bila menyangkut seluruh baris. */
  column: string | null;
  kind: "required" | "invalid" | "formula" | "duplicate" | "shape";
  /** Tidak pernah memuat isi sel, supaya aman ditampilkan dan disalin. */
  message: string;
};
export type ImportRow<Row> =
  | { line: number; status: "ready"; data: Row }
  | { line: number; status: "failed"; issues: RowIssue[] };
export type FileProblem = {
  kind: "empty" | "encoding" | "size" | "syntax" | "header";
  line: number | null;
  message: string;
};
export type ImportPreview<Row> =
  | { ok: false; problems: FileProblem[] }
  | { ok: true; rows: ImportRow<Row>[]; ready: number; failed: number; ignoredColumns: string[] };

type RowSchema<Row> = {
  safeParse: (
    value: unknown,
  ) =>
    | { success: true; data: Row }
    | { success: false; error: { issues: readonly { path: PropertyKey[]; message: string }[] } };
};

/** Yang berbeda untuk setiap jenis data. Selebihnya sama untuk semua impor. */
export type ImportDefinition<Row, Key extends string> = {
  columns: readonly ImportColumn<Key>[];
  /** Schema Zod dari `@cic/contracts`, sama dengan yang dipakai server. */
  schema: RowSchema<Row>;
  optional: ReadonlySet<Key>;
  /** Kolom berkas ekspor yang boleh ada tetapi tidak dipakai. */
  ignoredHeaders?: ReadonlySet<string>;
  /** Mengubah isi sel menjadi nilai yang diperiksa `schema`. */
  normalize: (key: Key, value: string) => unknown;
  /** Kesalahan khas spreadsheet, dengan pesan yang lebih jelas daripada pesan `schema`. */
  issueOf?: (key: Key, value: string) => string | null;
  /** Kolom yang isinya tidak boleh berulang di dalam berkas. `read` mengembalikan bentuk bakunya. */
  unique: readonly { key: Key; label: string; read: (value: string) => string | undefined }[];
};

/** Sel yang pasti rumus. `+` dan `-` tidak termasuk, karena sah untuk WA dan teks biasa. */
const FORMULA = /^[=@\uFF1D\uFF20]/u;
const SPREADSHEET_ERROR = /^#(?:REF!|NAME\?|VALUE!|N\/A|DIV\/0!|NULL!|NUM!)/i;
const SCIENTIFIC = /^\+?\d(?:[.,]\d+)?E\+?\d+$/i;

export const phoneIssue = (value: string) =>
  SCIENTIFIC.test(value)
    ? "Nomor berubah menjadi angka Excel. Format kolomnya sebagai teks, lalu isi ulang."
    : null;
/** Kode Kemendagri sering ditulis bertitik, misalnya 32.01. */
export const regionCode = (value: string) => value.replace(/^(\d{2})\.(\d{2})$/, "$1$2");

/** Melepas juga awalan `'` yang dipasang ekspor (atau pengguna) di depan rumus. */
const clean = (cell: string) => unguardFormulas(cell.trim()).trim();
const headerName = (cell: string) =>
  clean(cell)
    .toLowerCase()
    .replace(/[\s_]+/g, "_");

/**
 * Memeriksa berkas impor di browser tanpa mengirim apa pun. Server tetap memeriksa ulang semuanya,
 * termasuk hal yang tidak bisa diketahui di sini, misalnya kode pilihan dan data yang sudah ada.
 */
export function readImport<Row, Key extends string>(
  source: string,
  definition: ImportDefinition<Row, Key>,
): ImportPreview<Row> {
  const { columns, schema, optional, ignoredHeaders, normalize, issueOf, unique } = definition;
  const keyOf = new Map<string, Key>(columns.map(({ key, header }) => [header, key]));
  const headerOf = new Map<PropertyKey, string>(columns.map(({ key, header }) => [key, header]));

  function readHeader(cells: string[]) {
    const problems: FileProblem[] = [];
    const keys: (Key | null)[] = [];
    const ignored: string[] = [];
    const seen = new Set<string>();
    const add = (message: string) => problems.push({ kind: "header", line: 1, message });

    for (const [index, cell] of cells.entries()) {
      const name = headerName(cell);
      const key = keyOf.get(name) ?? null;
      if (!name) add(`Judul kolom ke-${index + 1} kosong.`);
      else if (seen.has(name)) add(`Kolom "${name}" muncul lebih dari sekali.`);
      else if (ignoredHeaders?.has(name)) ignored.push(name);
      // Isinya tidak disebut, karena baris pertama yang bukan judul bisa berisi data orang.
      else if (!key) add(`Kolom ke-${index + 1} tidak dikenal. Pakai judul kolom dari template.`);
      seen.add(name);
      keys.push(key);
    }
    const missing = columns.filter(({ header }) => !seen.has(header));
    if (missing.length > 0)
      add(`Kolom belum ada: ${missing.map(({ header }) => header).join(", ")}.`);
    return { problems, keys, ignored };
  }

  function readRow(line: number, cells: string[], keys: (Key | null)[]): ImportRow<Row> {
    if (cells.length !== keys.length)
      return {
        line,
        status: "failed",
        issues: [
          {
            column: null,
            kind: "shape",
            message: `Berisi ${cells.length} kolom, seharusnya ${keys.length}. Periksa koma dan tanda kutip.`,
          },
        ],
      };
    const issues: RowIssue[] = [];
    const row: Partial<Record<Key, unknown>> = {};
    const flagged = new Set<PropertyKey>();
    const flag = (key: PropertyKey, kind: RowIssue["kind"], message: string) => {
      if (flagged.has(key)) return;
      flagged.add(key);
      issues.push({ column: headerOf.get(key) ?? null, kind, message });
    };
    keys.forEach((key, index) => {
      if (!key) return;
      const value = clean(cells[index] ?? "");
      row[key] = normalize(key, value);
      if (!value) {
        if (!optional.has(key)) flag(key, "required", "Wajib diisi.");
      } else if (FORMULA.test(value) || SPREADSHEET_ERROR.test(value))
        flag(key, "formula", "Berisi rumus atau galat spreadsheet. Isi dengan teks biasa.");
      else {
        const message = issueOf?.(key, value);
        if (message) flag(key, "invalid", message);
      }
    });
    const result = schema.safeParse(row);
    if (!result.success)
      for (const { path, message } of result.error.issues) flag(path[0] ?? "", "invalid", message);
    if (issues.length === 0 && result.success) return { line, status: "ready", data: result.data };
    return { line, status: "failed", issues };
  }

  /**
   * Isi yang sudah muncul di baris sebelumnya. Dihitung juga terhadap baris yang gagal karena hal
   * lain, supaya hasilnya tidak berubah-ubah saat baris itu diperbaiki.
   */
  function markDuplicates(
    rows: ImportRow<Row>[],
    records: { cells: string[] }[],
    keys: (Key | null)[],
  ): ImportRow<Row>[] {
    const firstLine = new Map<string, number>();
    return rows.map((row, index) => {
      const cells = records[index]?.cells ?? [];
      if (cells.length !== keys.length) return row;
      const issues: RowIssue[] = [];
      for (const { key, label, read } of unique) {
        const value = read(clean(cells[keys.indexOf(key)] ?? ""));
        if (!value) continue;
        const first = firstLine.get(`${key} ${value}`);
        if (first === undefined) firstLine.set(`${key} ${value}`, row.line);
        else
          issues.push({
            column: headerOf.get(key) ?? null,
            kind: "duplicate",
            message: `${label} sama dengan baris ${first}.`,
          });
      }
      if (issues.length === 0) return row;
      const previous = row.status === "failed" ? row.issues : [];
      return { line: row.line, status: "failed", issues: [...previous, ...issues] };
    });
  }

  const fail = (
    kind: FileProblem["kind"],
    message: string,
    line: number | null = null,
  ): ImportPreview<Row> => ({ ok: false, problems: [{ kind, line, message }] });

  if (source.length > MAX_IMPORT_CHARACTERS)
    return fail("size", "Berkas terlalu besar. Bagi menjadi beberapa berkas.");
  // Karakter pengganti muncul bila berkas bukan UTF-8; huruf aslinya sudah hilang dan tidak ditebak.
  if (source.includes("\uFFFD") || source.includes("\0"))
    return fail(
      "encoding",
      "Berkas tidak tersimpan sebagai UTF-8. Simpan ulang sebagai CSV UTF-8.",
    );
  const parsed = parseCsv(source);
  if (!parsed.ok) return fail("syntax", parsed.problem.message, parsed.problem.line);

  const [header, ...body] = parsed.records;
  if (!header) return fail("empty", "Berkas kosong.");
  const { problems, keys, ignored } = readHeader(header.cells);
  if (problems.length > 0)
    return { ok: false, problems: problems.map((problem) => ({ ...problem, line: header.line })) };
  // Baris yang hanya berisi pemisah adalah sisa format spreadsheet, bukan data.
  const records = body.filter(({ cells }) => cells.some((cell) => cell.trim()));
  if (records.length === 0) return fail("empty", "Belum ada baris data di bawah judul kolom.");
  if (records.length > MAX_IMPORT_ROWS)
    return fail(
      "size",
      `Paling banyak ${MAX_IMPORT_ROWS} baris per berkas. Bagi menjadi beberapa berkas.`,
    );

  const rows = markDuplicates(
    records.map(({ line, cells }) => readRow(line, cells, keys)),
    records,
    keys,
  );
  const ready = rows.filter((row) => row.status === "ready").length;
  return { ok: true, rows, ready, failed: rows.length - ready, ignoredColumns: ignored };
}
