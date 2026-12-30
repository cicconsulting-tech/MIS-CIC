import { describe, expect, it, vi } from "vitest";
import type { Actor } from "./actor";
import { StaleVersionError } from "./app-error";
import { type CheckedImportRow, createImportRows, type ImportStore } from "./import-rows";

const actor: Actor = { userId: "u", name: "Uji", permissions: new Map() };
type Checked = CheckedImportRow<string, "nama">;
const ready = (entry: string): Checked => ({
  result: { status: "ready", code: null, issues: [] },
  entry,
  inUse: false,
});
const exists: Checked = {
  result: { status: "exists", code: "LAMA", issues: [] },
  entry: null,
  inUse: true,
};
const failed: Checked = {
  result: { status: "failed", code: null, issues: [{ field: "nama", message: "Salah." }] },
  entry: null,
  inUse: true,
};

function setup(...answers: Checked[][]) {
  const check = vi.fn<(rows: readonly string[]) => Promise<Checked[]>>();
  for (const answer of answers) check.mockResolvedValueOnce(answer);
  const store = {
    createMany: vi.fn<ImportStore<string>["createMany"]>(async (entries) =>
      entries.map((entry) => `KODE-${entry}`),
    ),
    recordCheck: vi.fn<ImportStore<string>["recordCheck"]>(async () => {}),
  };
  return { store, check, run: createImportRows({ store, check, now: () => 7 }) };
}
const request = (dryRun: boolean) => ({ dryRun, rows: ["a", "b", "c"] });
const statuses = (results: { status: string }[]) => results.map(({ status }) => status);

describe("engine impor", () => {
  it("pemeriksaan tidak menyimpan, dan dicatat jumlahnya saja", async () => {
    const { store, run } = setup([ready("a"), exists, failed]);
    expect(statuses(await run(actor, request(true)))).toEqual(["ready", "exists", "failed"]);
    expect(store.createMany).not.toHaveBeenCalled();
    expect(store.recordCheck).toHaveBeenCalledExactlyOnceWith({ rows: 3, inUse: 2 }, actor, 7);
  });

  it("satu baris gagal menahan seluruh potongan", async () => {
    const { store, run } = setup([ready("a"), failed, ready("c")]);
    expect(statuses(await run(actor, request(false)))).toEqual(["ready", "failed", "ready"]);
    expect(store.createMany).not.toHaveBeenCalled();
  });

  it("menyimpan yang siap saja, dan kodenya kembali ke baris yang benar", async () => {
    const { store, run } = setup([ready("a"), exists, ready("c")]);
    expect((await run(actor, request(false))).map(({ status, code }) => [status, code])).toEqual([
      ["imported", "KODE-a"],
      ["exists", "LAMA"],
      ["imported", "KODE-c"],
    ]);
    expect(store.createMany).toHaveBeenCalledExactlyOnceWith(["a", "c"], actor, 7);
    expect(store.recordCheck).not.toHaveBeenCalled();
  });

  it("berkas yang sudah masuk seluruhnya tidak menyimpan apa pun", async () => {
    const { store, run } = setup([exists, exists, exists]);
    await run(actor, request(false));
    expect(store.createMany).not.toHaveBeenCalled();
    expect(store.recordCheck).toHaveBeenCalledOnce();
  });

  it("bentrok saat menyimpan diperiksa ulang sekali, dan tidak diulang menyimpan", async () => {
    const { store, check, run } = setup(
      [ready("a"), ready("b"), ready("c")],
      [ready("a"), failed, ready("c")],
    );
    store.createMany.mockRejectedValueOnce(new StaleVersionError());
    expect(statuses(await run(actor, request(false)))).toEqual(["ready", "failed", "ready"]);
    expect(check).toHaveBeenCalledTimes(2);
    expect(store.createMany).toHaveBeenCalledOnce();
  });

  it("bentrok tanpa sebab yang terlihat dan galat lain diteruskan", async () => {
    const all = [ready("a"), ready("b"), ready("c")];
    const stale = setup(all, all);
    stale.store.createMany.mockRejectedValueOnce(new StaleVersionError());
    await expect(stale.run(actor, request(false))).rejects.toBeInstanceOf(StaleVersionError);
    const broken = setup(all);
    broken.store.createMany.mockRejectedValueOnce(new Error("rusak"));
    await expect(broken.run(actor, request(false))).rejects.toThrow("rusak");
    expect(broken.check).toHaveBeenCalledOnce();
  });
});
