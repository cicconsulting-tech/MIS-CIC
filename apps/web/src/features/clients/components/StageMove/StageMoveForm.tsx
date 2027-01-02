import type { ClientStages } from "@cic/contracts";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { SelectField, TextAreaField } from "@/components/molecules/FormField";
import { ConfirmDialog } from "@/components/organisms/Dialog";
import type { StageDraft } from "./stage-draft";

type Kind = ClientStages["moves"][number]["kind"];
/** Satu tujuan yang boleh menurut server. `value` adalah pengenal tahapnya. */
export type StageMove = { value: string; label: string; kind: Kind; needsReason: boolean };
type Props = {
  moves: readonly StageMove[];
  draft: Pick<StageDraft, "to" | "reason" | "reasonProblem">;
  onDraft: (change: Partial<StageDraft>) => void;
  /** Perpindahan yang mengakhiri atau membuka kembali dikonfirmasi lebih dulu, dengan kalimat ini. */
  confirmations: Partial<Record<Kind, string>>;
  busy: boolean;
  /** Keterangan mengapa tombolnya belum bisa dipakai. */
  blocked?: ReactNode;
  /** Diperiksa saat ditekan, karena keadaannya bisa lebih baru daripada yang tergambar. */
  isBlocked?: () => boolean;
  /** Mengirim perpindahannya dan mengurus sendiri kegagalannya. */
  onMove: (move: StageMove) => Promise<void>;
};

const NOTES: Partial<Record<Kind, string>> = {
  advance: "tahap berikutnya",
  skip: "melompat",
  back: "mundur",
  reopen: "membuka kembali",
};

/** Layar tidak tahu aturannya; semuanya dari `moves`, dan server memeriksanya lagi. */
export function StageMoveForm({
  moves,
  draft: { to, reason, reasonProblem },
  onDraft,
  confirmations,
  busy,
  blocked,
  isBlocked = () => false,
  onMove,
}: Props) {
  const [isConfirming, setIsConfirming] = useState(false);
  // Tujuan yang tidak berlaku lagi sesudah data dimuat ulang dianggap belum dipilih.
  const move = moves.find(({ value }) => value === to);

  async function send(chosen: StageMove) {
    await onMove(chosen);
    setIsConfirming(false);
  }

  function submit() {
    if (isBlocked()) return;
    if (!move) return onDraft({ problem: "Pilih tahap tujuannya." });
    if (move.needsReason && !reason.trim()) return onDraft({ reasonProblem: "Tulis alasannya." });
    if (confirmations[move.kind]) return setIsConfirming(true);
    return void send(move);
  }

  if (moves.length === 0) return null;
  return (
    <form
      aria-label="Pindahkan tahap"
      noValidate
      className="mb-4 grid gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <SelectField
        label="Pindahkan ke"
        value={move ? to : ""}
        choices={[
          { value: "", label: "Pilih tahap" },
          ...moves.map(({ value, label, kind }) => ({
            value,
            label: NOTES[kind] ? `${label} (${NOTES[kind]})` : label,
          })),
        ]}
        onChange={(event) =>
          onDraft({ to: event.target.value, problem: null, reasonProblem: undefined })
        }
      />
      {move?.needsReason && (
        <TextAreaField
          label="Alasan"
          hint="Jangan menulis omzet, modal, kinerja, atau hasil assessment di sini."
          maxLength={500}
          value={reason}
          error={reasonProblem}
          onChange={(event) => onDraft({ reason: event.target.value, reasonProblem: undefined })}
        />
      )}
      {blocked && (
        <p role="status" className="rounded-control bg-accent-soft px-3 py-2 text-accent-ink">
          {blocked}
        </p>
      )}
      <Button type="submit" className="justify-self-start" busy={busy} disabled={Boolean(blocked)}>
        Pindahkan
      </Button>
      {isConfirming && move && (
        <ConfirmDialog
          title={`Pindahkan ke ${move.label}?`}
          message={confirmations[move.kind] ?? ""}
          confirmLabel="Pindahkan"
          variant={move.kind === "lose" ? "danger" : "primary"}
          busy={busy}
          onClose={() => !busy && setIsConfirming(false)}
          onConfirm={() => send(move)}
        />
      )}
    </form>
  );
}
