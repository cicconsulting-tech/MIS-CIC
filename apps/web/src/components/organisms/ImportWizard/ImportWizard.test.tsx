import type { ImportColumn, ImportResult } from "@cic/contracts";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { ImportWizard } from "./ImportWizard";

const COLUMNS: readonly ImportColumn[] = [
  { key: "businessName", header: "nama_usaha" },
  { key: "ownerPhoneE164", header: "wa_pemilik" },
];
const POSSIBLE = "Kemungkinan duplikat dari CIC-C-0007. Dilewati; data yang ada tidak diubah.";
const possible = (status: "exists" | "archived"): ImportResult => ({
  status,
  code: "CIC-C-0007",
  issues: [{ field: "ownerPhoneE164", message: POSSIBLE }],
});
const plain = (status: ImportResult["status"], code: string | null = null): ImportResult => ({
  status,
  code,
  issues: [],
});

/** Memeriksa berkas berisi satu baris untuk setiap jawaban server. */
async function check(results: ImportResult[]) {
  const send = vi.fn(async (_dryRun: boolean, _rows: string[]) => results);
  render(
    <ImportWizard<string>
      title="Impor contoh"
      description=""
      itemLabel="klien"
      templateFilename="contoh.csv"
      columns={COLUMNS}
      preview={() => ({
        ok: true,
        ready: results.length,
        failed: 0,
        ignoredColumns: [],
        rows: results.map((_, i) => ({ line: i + 2, status: "ready", data: `rahasia-${i}` })),
      })}
      write={{ isCurrent: () => true, send }}
      onClose={() => {}}
    />,
  );
  fireEvent.change(screen.getByLabelText("Berkas CSV"), {
    target: { files: [new File(["x"], "contoh.csv", { type: "text/csv" })] },
  });
  await screen.findByRole("button", { name: "Tutup" });
  await vi.waitFor(() =>
    expect(screen.getByRole("status").textContent).not.toMatch(/Memeriksa|belum diperiksa/),
  );
  return { send, status: () => screen.getByRole("status").textContent };
}
const review = () => screen.getByRole("region", { name: "Baris yang dilewati dan perlu dicek" });

it("kemungkinan duplikat menyebut baris, pembanding, dan alasannya, tanpa disebut sudah ada", async () => {
  const { status } = await check([possible("exists"), plain("ready")]);
  const [row, ...others] = within(review()).getAllByRole("listitem");
  expect(others).toEqual([]);
  expect(row?.textContent).toBe(`Baris 2 · data pembanding CIC-C-0007wa_pemilik: ${POSSIBLE}`);
  expect(status()).toBe("contoh.csv: 1 siap diimpor, 1 dilewati, perlu dicek");
  expect(document.body.textContent).not.toMatch(/sudah ada/i);
});

it("duplikat yang sudah dipastikan tetap terpisah dari kemungkinan duplikat", async () => {
  const { status } = await check([plain("exists", "KONS-1"), possible("exists")]);
  expect(screen.getByText("Data sudah ada dan dilewati: baris 2.")).toBeTruthy();
  expect(within(review()).getAllByRole("listitem")).toHaveLength(1);
  expect(within(review()).getByText("Baris 3")).toBeTruthy();
  expect(status()).toBe("contoh.csv: 1 sudah ada, 1 dilewati, perlu dicek");
});

it("yang terarsip menyebut alasannya bila ada, dan tetap ringkas bila tidak", async () => {
  await check([plain("archived"), possible("archived")]);
  expect(
    screen.getByText("Data terarsip tidak dipulihkan oleh impor: baris 2.").textContent,
  ).toBeTruthy();
  expect(within(review()).getByRole("listitem").textContent).toContain(
    "Baris 3 · data pembanding CIC-C-0007 (terarsip)",
  );
});

it("baris yang dilewati tidak ikut disimpan, dan isi berkas tidak ditampilkan", async () => {
  const { send } = await check([possible("exists"), plain("ready")]);
  expect(document.body.innerHTML).not.toContain("rahasia");
  send.mockResolvedValueOnce([plain("imported", "CIC-C-0008")]);
  fireEvent.click(screen.getByRole("button", { name: "Impor 1 klien" }));
  await screen.findByText("Laporan hasil impor");
  expect(send).toHaveBeenLastCalledWith(false, ["rahasia-1"]);
  expect(review().textContent).toContain(POSSIBLE);
});

it("tanpa kemungkinan duplikat, bagian yang perlu dicek tidak tampil", async () => {
  await check([plain("exists"), { ...possible("exists"), status: "failed", code: null }]);
  expect(screen.queryByRole("region", { name: /perlu dicek/ })).toBeNull();
  expect(screen.getByRole("region", { name: "Baris yang perlu diperbaiki" })).toBeTruthy();
});
