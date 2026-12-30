import { type ManualMemberInput, manualMemberSchema } from "@cic/contracts";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Button } from "@/components/atoms/Button";
import { TextField } from "@/components/molecules/FormField";
import { useToast } from "@/components/molecules/Toast";
import { Dialog, DialogActions } from "@/components/organisms/Dialog";
import { applyServerErrors } from "@/lib/form-errors";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useCreateManualMember } from "../../api";

export function MemberCreateDialog({ onClose }: { onClose: () => void }) {
  const save = useCreateManualMember();
  const toast = useToast();
  const [problem, setProblem] = useState<string | null>(null);
  const form = useForm<ManualMemberInput>({
    resolver: zodResolver(manualMemberSchema),
    defaultValues: { name: "", email: "" },
  });
  const { errors } = form.formState;
  const close = () => {
    if (!save.isPending) onClose();
  };
  const submit = form.handleSubmit(async (input) => {
    setProblem(null);
    try {
      await save.mutateAsync(input);
      if (!save.isCurrent()) return;
      toast("Member ditambahkan dengan status nonaktif.");
      onClose();
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (save.isCurrent()) setProblem(applyServerErrors(form, error));
    }
  });

  return (
    <Dialog title="Tambah Member" onClose={close}>
      <form noValidate onSubmit={submit} className="grid gap-3">
        <p className="text-ink-soft">
          Akun dibuat nonaktif. Persetujuan pemrosesan data harus diberikan oleh Member sendiri.
        </p>
        <TextField
          label="Nama lengkap"
          autoComplete="off"
          required
          error={errors.name?.message}
          {...form.register("name")}
        />
        <TextField
          label="Email Google"
          type="email"
          autoComplete="off"
          required
          error={errors.email?.message}
          {...form.register("email")}
        />
        {problem && (
          <p role="alert" className="text-danger">
            {problem}
          </p>
        )}
        <DialogActions onClose={close}>
          <Button type="submit" busy={save.isPending}>
            Tambah Member
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
