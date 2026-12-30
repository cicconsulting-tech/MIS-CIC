import type { ImportRequest, ImportResult } from "@cic/contracts";
import type { Actor } from "./actor";
import { StaleVersionError } from "./app-error";

export type CheckedImportRow<Entry, Key extends string> = {
  result: ImportResult<Key>;
  /** Yang akan disimpan. Hanya terisi bila `result.status` adalah `ready`. */
  entry: Entry | null;
  /** Kuncinya, misalnya email atau WA, diketahui sudah dipakai. Hanya jumlahnya yang dicatat. */
  inUse: boolean;
};
export type ImportCheckAudit = { rows: number; inUse: number };

export interface ImportStore<Entry> {
  /**
   * Menyimpan semuanya beserta auditnya dalam satu batch, atau tidak sama sekali, dan mengembalikan
   * kodenya dengan urutan yang sama, atau null bila datanya tidak punya kode. Gagal dengan StaleVersionError bila datanya berubah sejak
   * diperiksa.
   */
  createMany(entries: readonly Entry[], actor: Actor, at: number): Promise<(string | null)[]>;
  /** Satu catatan per permintaan yang hanya memeriksa: jumlah saja, tanpa isi barisnya. */
  recordCheck(check: ImportCheckAudit, actor: Actor, at: number): Promise<void>;
}

type Dependencies<Row, Entry, Key extends string> = {
  store: ImportStore<Entry>;
  /** Memeriksa satu potongan terhadap isi database, termasuk baris berulang di dalamnya. */
  check: (rows: readonly Row[]) => Promise<CheckedImportRow<Entry, Key>[]>;
  now: () => number;
};

/**
 * Alur satu potongan untuk semua impor: periksa, lalu simpan semua atau tidak sama sekali. Hak akses
 * diperiksa use case pemanggil. Pemeriksaan browser tidak dipercaya.
 */
export function createImportRows<Row, Entry, Key extends string>({
  store,
  check,
  now,
}: Dependencies<Row, Entry, Key>) {
  /**
   * Jawaban pemeriksaan memberi tahu data mana yang sudah dipakai, jadi dicatat dulu sebelum dikirim.
   * Permintaan yang menyimpan sudah punya catatannya sendiri di batch yang sama.
   */
  const recorded = async (checked: CheckedImportRow<Entry, Key>[], actor: Actor) => {
    const inUse = checked.filter((row) => row.inUse).length;
    await store.recordCheck({ rows: checked.length, inUse }, actor, now());
    return checked.map(({ result }) => result);
  };

  return async (
    actor: Actor,
    { dryRun, rows }: ImportRequest<Row>,
  ): Promise<ImportResult<Key>[]> => {
    const checked = await check(rows);
    // Satu baris yang gagal menahan seluruh potongan; baris lain tetap berstatus "ready".
    if (dryRun || checked.some(({ result }) => result.status === "failed"))
      return recorded(checked, actor);
    const entries = checked.flatMap(({ entry }) => (entry === null ? [] : [entry]));
    if (entries.length === 0) return recorded(checked, actor);

    let codes: (string | null)[];
    try {
      codes = await store.createMany(entries, actor, now());
    } catch (error) {
      if (!(error instanceof StaleVersionError)) throw error;
      // Orang lain menyimpan bersamaan. Pemeriksaan ulang menunjukkan baris mana yang bentrok.
      const again = await check(rows);
      if (again.some(({ result }) => result.status !== "ready")) return recorded(again, actor);
      throw error;
    }
    let next = 0;
    return checked.map(({ result }) =>
      result.status === "ready"
        ? { status: "imported", code: codes[next++] ?? null, issues: [] }
        : result,
    );
  };
}
