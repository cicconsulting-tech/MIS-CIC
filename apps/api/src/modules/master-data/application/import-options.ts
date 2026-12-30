import type {
  Option,
  OptionImportKey,
  OptionImportRequest,
  OptionImportResult,
  OptionImportRow,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import {
  type CheckedImportRow,
  createImportRows,
  type ImportStore,
} from "../../../kernel/import-rows";
import { NO_CODE, optionCode } from "../domain/option-code";
import type { NewOption } from "./ports";

export type ExistingOption = Pick<Option, "set" | "code" | "label" | "isActive">;
export type WantedOption = Pick<Option, "set" | "code" | "label">;

export interface OptionImportStore extends ImportStore<NewOption> {
  /** Pilihan di kelompok yang sama yang kode atau namanya sudah dipakai. */
  findTaken(wanted: readonly WantedOption[]): Promise<ExistingOption[]>;
}

type Dependencies = { store: OptionImportStore; newId: () => string; now: () => number };
type Checked = CheckedImportRow<NewOption, OptionImportKey>;

const sameLabel = (left: string, right: string) => left.toLowerCase() === right.toLowerCase();

/** Pilihan yang sudah ada dilewati; nama, urutan, dan statusnya tidak pernah diubah oleh impor. */
export function createImportOptions({ store, newId, now }: Dependencies) {
  const check = async (rows: readonly OptionImportRow[]): Promise<Checked[]> => {
    const wanted = rows.map((row) => ({ ...row, code: optionCode(row.label) }));
    const taken = await store.findTaken(wanted);
    const earlier = new Set<string>();
    return wanted.map((row): Checked => {
      const failed = (message: string, inUse: boolean): Checked => ({
        result: { status: "failed", code: null, issues: [{ field: "label", message }] },
        entry: null,
        inUse,
      });
      if (!row.code) return failed(NO_CODE, false);
      const key = `${row.set}:${row.code}`;
      if (earlier.has(key)) return failed("Pilihan ini berulang di dalam berkas.", false);
      earlier.add(key);

      const inSet = taken.filter(({ set }) => set === row.set);
      const same = inSet.find(({ label }) => sameLabel(label, row.label));
      if (same)
        return {
          result: {
            status: same.isActive ? "exists" : "archived",
            code: same.code,
            issues: same.isActive
              ? []
              : [
                  {
                    field: "label",
                    message: "Sudah ada tetapi nonaktif. Aktifkan lewat Kategori.",
                  },
                ],
          },
          entry: null,
          inUse: true,
        };
      const clash = inSet.find(({ code }) => code === row.code);
      if (clash) return failed(`Kode "${row.code}" sudah dipakai pilihan "${clash.label}".`, true);
      return {
        result: { status: "ready", code: null, issues: [] },
        entry: { id: newId(), set: row.set, code: row.code, label: row.label, createdAt: now() },
        inUse: false,
      };
    });
  };
  const importRows = createImportRows({ store, check, now });
  return (actor: Actor, request: OptionImportRequest): Promise<OptionImportResult[]> =>
    importRows(actor, request);
}
