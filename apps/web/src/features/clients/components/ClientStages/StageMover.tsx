import type { ClientStageKey, ClientStages } from "@cic/contracts";
import { useToast } from "@/components/molecules/Toast";
import { ApiError } from "@/lib/api-client";
import { useIsOpen } from "@/lib/use-is-open";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useChangeClient } from "../../api";
import { useFollowOnBoard, useForgetBoardProblem, usePendingMove } from "../../board-moves";
import {
  isNotSent,
  isOffline,
  LAST_NOT_SENT,
  OFFLINE_REASON,
  pressOnce,
} from "../../stage-dispatch";
import { isUnknownResult, problemAfterLeaving, problemOf } from "../../write-problems";
import { EMPTY_DRAFT, type StageDraft, type StageMove, StageMoveForm } from "../StageMove";

type Props = {
  clientId: string;
  /** Tujuan yang boleh menurut server, beserta versi klien saat dihitung. */
  stages: Pick<ClientStages, "version" | "moves">;
  draft: StageDraft;
  onDraft: (change: Partial<StageDraft>) => void;
};

const CONFIRMATIONS: Partial<Record<StageMove["kind"], string>> = {
  complete: "Klien keluar dari papan aktif. Membukanya kembali butuh alasan.",
  lose: "Klien keluar dari papan aktif, tetapi tetap ada di daftar. Bila dibuka kembali, klien mulai lagi dari tahap awal dan harus melewati Akad lagi.",
  reopen: "Klien kembali aktif di tahap yang dipilih.",
};

const UNCERTAIN =
  "Belum pasti tersimpan. Periksa tahap dan riwayatnya sebelum memindahkannya lagi.";

/** Mengirim perpindahan tahap klien, serta menjaga panel dan papan CRM tetap sejalan. */
export function StageMover({ clientId, stages, draft, onDraft }: Props) {
  const change = useChangeClient(clientId);
  const toast = useToast();
  const isOpen = useIsOpen();
  const forgetBoardProblem = useForgetBoardProblem();
  const followOnBoard = useFollowOnBoard();
  const { pending, isWaiting } = usePendingMove();

  /** Yang tidak terkirim tidak membuktikan apa pun tentang perpindahan sebelumnya. */
  const notSent =
    draft.uncertainVersion === stages.version
      ? `${UNCERTAIN} ${LAST_NOT_SENT}`
      : `Klien belum dipindahkan. ${OFFLINE_REASON}`;

  async function send({ value, label, needsReason }: StageMove) {
    if (isWaiting()) return;
    onDraft({ message: null, problem: null });
    if (isOffline()) return onDraft({ problem: notSent });
    // Sebelum dikirim, karena papan sudah mulai dibaca ulang saat jawabannya diolah.
    if (change.isCurrent()) followOnBoard(clientId);
    try {
      const input = {
        version: stages.version,
        // Hanya dari `moves`, jadi selalu kunci tahap klien.
        to: value as ClientStageKey,
        ...(needsReason && { reason: draft.reason }),
      };
      await pressOnce(change.isCurrent, (press) =>
        change.mutateAsync({ kind: "stage", input, press }),
      );
      if (!change.isCurrent()) return;
      forgetBoardProblem(clientId);
      const done = `Klien dipindahkan ke ${label}.`;
      onDraft({ ...EMPTY_DRAFT, message: done });
      if (!isOpen.current) toast(done);
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (!change.isCurrent()) return;
      else if (!isOpen.current) toast(problemAfterLeaving(error));
      else if (error instanceof ApiError && error.fields.reason)
        onDraft({ reasonProblem: error.fields.reason });
      else if (isNotSent(error)) onDraft({ problem: notSent });
      else if (isUnknownResult(error))
        onDraft({ problem: UNCERTAIN, uncertainVersion: stages.version });
      else onDraft({ problem: problemOf(error) });
    }
  }

  return (
    <StageMoveForm
      moves={stages.moves.map(({ key, ...move }) => ({ ...move, value: key }))}
      draft={draft}
      onDraft={onDraft}
      confirmations={CONFIRMATIONS}
      busy={change.isPending}
      blocked={
        pending &&
        `Belum bisa dipakai: perpindahan ${pending.card.businessName} dari papan CRM masih menunggu jawaban server.`
      }
      isBlocked={isWaiting}
      onMove={send}
    />
  );
}
