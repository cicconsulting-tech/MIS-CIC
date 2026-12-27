import { type ReactNode, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { useToast } from "@/components/molecules/Toast";
import { Dialog, DialogActions } from "@/components/organisms/Dialog";
import { useIsOpen } from "@/lib/use-is-open";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { type ProjectChange, useChangeProject } from "../../api";
import { problemOf } from "../../labels";

type Props = {
  projectId: string;
  title: string;
  confirmLabel: string;
  done: string;
  danger?: boolean;
  /** Teks berarti isiannya belum lengkap. */
  changeOf: () => ProjectChange | string;
  onClose: () => void;
  children: ReactNode;
};

/** Satu tindakan pada proyek: isian, pengiriman, dan pesannya. Tertutup hanya bila berhasil. */
export function ActionDialog(props: Props) {
  const { projectId, title, confirmLabel, done, danger, changeOf, onClose, children } = props;
  const change = useChangeProject(projectId);
  const toast = useToast();
  const isOpen = useIsOpen();
  const [problem, setProblem] = useState<string | null>(null);

  async function send() {
    const input = changeOf();
    if (typeof input === "string") return setProblem(input);
    setProblem(null);
    try {
      await change.mutateAsync(input);
      if (!change.isCurrent()) return;
      toast(done);
      if (isOpen.current) onClose();
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (!change.isCurrent()) return;
      else if (isOpen.current) setProblem(problemOf(error));
      else toast("Perubahan proyek belum tersimpan. Periksa lagi datanya.");
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      <form
        noValidate
        className="grid gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          if (!change.isPending) void send();
        }}
      >
        {children}
        {problem && (
          <p role="alert" className="text-danger">
            {problem}
          </p>
        )}
        <DialogActions onClose={onClose}>
          <Button type="submit" variant={danger ? "danger" : "primary"} busy={change.isPending}>
            {confirmLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
