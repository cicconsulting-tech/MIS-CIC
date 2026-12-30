import type { ImportColumn, ImportResult } from "@cic/contracts";
import type { ImportRow } from "./read-import";

/** Satu baris berkas beserta keadaannya sekarang. Hanya disimpan di memori layar impor. */
export type TrackedRow<Row> = {
  line: number;
  code: string | null;
  /** Null bila bentuknya sudah salah di browser, jadi tidak pernah dikirim. */
  data: Row | null;
  status: "unchecked" | ImportResult["status"];
  issues: { column: string | null; message: string }[];
};

export const trackRows = <Row>(rows: readonly ImportRow<Row>[]): TrackedRow<Row>[] =>
  rows.map((row) =>
    row.status === "ready"
      ? { line: row.line, code: null, data: row.data, status: "unchecked", issues: [] }
      : { line: row.line, code: null, data: null, status: "failed", issues: row.issues },
  );

/** Jawaban server berurutan sama dengan baris yang dikirim. */
export function applyResults<Row>(
  rows: readonly TrackedRow<Row>[],
  sent: readonly TrackedRow<Row>[],
  results: readonly ImportResult[],
  columns: readonly ImportColumn[],
): TrackedRow<Row>[] {
  const headerOf = new Map(columns.map(({ key, header }) => [key, header]));
  const byLine = new Map(sent.map(({ line }, index) => [line, results[index]]));
  return rows.map((row) => {
    const result = byLine.get(row.line);
    if (!result) return row;
    const issues = result.issues.map(({ field, message }) => ({
      column: headerOf.get(field) ?? null,
      message,
    }));
    return { ...row, status: result.status, code: result.code, issues };
  });
}

export const countOf = (
  rows: readonly TrackedRow<unknown>[],
  status: TrackedRow<unknown>["status"],
) => rows.filter((row) => row.status === status).length;
