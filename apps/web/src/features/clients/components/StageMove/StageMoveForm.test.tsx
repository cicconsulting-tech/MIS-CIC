import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { expect, it, vi } from "vitest";
import { EMPTY_DRAFT, type StageDraft, type StageMove, StageMoveForm } from ".";

const MOVES: StageMove[] = [
  { value: "a", label: "Tahap A", kind: "advance", needsReason: false },
  { value: "b", label: "Tahap B", kind: "back", needsReason: true },
  { value: "c", label: "Berhenti", kind: "lose", needsReason: true },
];

type Changes = { moves?: StageMove[]; blocked?: string; isBlocked?: () => boolean };
function Example({ onMove, ...changes }: Changes & { onMove: () => Promise<void> }) {
  const [draft, setDraft] = useState<StageDraft>(EMPTY_DRAFT);
  return (
    <>
      {draft.problem && <p role="alert">{draft.problem}</p>}
      <StageMoveForm
        moves={MOVES}
        draft={draft}
        onDraft={(change) => setDraft((now) => ({ ...now, ...change }))}
        confirmations={{ lose: "Yakin dihentikan?" }}
        busy={false}
        onMove={onMove}
        {...changes}
      />
    </>
  );
}
function show(changes: Changes = {}) {
  const onMove = vi.fn(async () => {});
  render(<Example onMove={onMove} {...changes} />);
  return { onMove, user: userEvent.setup() };
}
const choose = (label: string) =>
  userEvent.selectOptions(screen.getByLabelText("Pindahkan ke"), screen.getByText(label));
const press = () => userEvent.click(screen.getByRole("button", { name: "Pindahkan" }));

it("menolak tanpa tujuan, lalu mengirim pilihan beserta pengenalnya", async () => {
  const { onMove } = show();
  await press();
  expect(screen.getByRole("alert").textContent).toContain("Pilih tahap tujuannya.");
  await choose("Tahap A (tahap berikutnya)");
  await press();
  expect(onMove).toHaveBeenCalledExactlyOnceWith(MOVES[0]);
});

it("menuntut alasan hanya untuk perpindahan yang membutuhkannya", async () => {
  const { onMove, user } = show();
  await choose("Tahap B (mundur)");
  await press();
  expect(screen.queryByText("Tulis alasannya.")).not.toBeNull();
  expect(onMove).not.toHaveBeenCalled();
  await user.type(screen.getByLabelText(/^Alasan/), "Salah tekan");
  await press();
  expect(onMove).toHaveBeenCalledOnce();
});

it("mengonfirmasi lebih dulu, lalu menutup dialognya sesudah selesai", async () => {
  const { onMove, user } = show();
  await choose("Berhenti");
  await user.type(screen.getByLabelText(/^Alasan/), "Tidak berminat");
  await press();
  const dialog = await screen.findByRole("dialog");
  expect(dialog.textContent).toContain("Yakin dihentikan?");
  expect(onMove).not.toHaveBeenCalled();
  const confirm = screen.getAllByRole("button", { name: "Pindahkan" }).at(-1) as HTMLElement;
  await user.click(confirm);
  expect(onMove).toHaveBeenCalledExactlyOnceWith(MOVES[2]);
  expect(screen.queryByRole("dialog")).toBeNull();
});

it("tidak mengirim selama terhalang", async () => {
  const { onMove } = show({ isBlocked: () => true });
  await choose("Tahap A (tahap berikutnya)");
  await press();
  expect(onMove).not.toHaveBeenCalled();
});

it("menampilkan sebab tombolnya belum bisa dipakai", () => {
  show({ blocked: "Masih menunggu." });
  expect(screen.getByRole("status").textContent).toContain("Masih menunggu.");
  expect(screen.getByRole<HTMLButtonElement>("button", { name: "Pindahkan" }).disabled).toBe(true);
});

it("tidak tampil bila tidak ada tujuan", () => {
  show({ moves: [] });
  expect(screen.queryByRole("form")).toBeNull();
});
