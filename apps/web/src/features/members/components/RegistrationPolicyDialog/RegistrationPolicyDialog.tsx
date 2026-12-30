import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SelectField } from "@/components/molecules/FormField";
import { useToast } from "@/components/molecules/Toast";
import { Dialog, DialogActions } from "@/components/organisms/Dialog";
import { ApiError } from "@/lib/api-client";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useChangeRegistrationPolicy, useRegistrationPolicy } from "../../api";

export function RegistrationPolicyDialog({ onClose }: { onClose: () => void }) {
  const policy = useRegistrationPolicy();
  const change = useChangeRegistrationPolicy();
  const toast = useToast();
  const [version, setVersion] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const close = () => {
    if (!change.isPending) onClose();
  };
  const current = policy.data;

  async function save() {
    if (!current || (!current.isOpen && !current.allowedConsentVersions.includes(version))) return;
    setProblem(null);
    try {
      await change.mutateAsync(
        current.isOpen
          ? { isOpen: false, version: current.version }
          : { isOpen: true, version: current.version, consentVersion: version },
      );
      if (!change.isCurrent()) return;
      toast(current.isOpen ? "Pendaftaran ditutup." : "Pendaftaran dibuka.");
      onClose();
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (change.isCurrent()) {
        setProblem(
          error instanceof ApiError ? error.message : "Pengaturan belum tersimpan. Coba lagi.",
        );
      }
    }
  }

  return (
    <Dialog title="Pengaturan pendaftaran" onClose={close}>
      {policy.isPending && <p role="status">Memuat pengaturan…</p>}
      {policy.isError && <ErrorNotice error={policy.error} onRetry={() => policy.refetch()} />}
      {current && (
        <div className="grid gap-3">
          {current.isOpen ? (
            <p>Status pengaturan tersimpan terbuka. Anda dapat menutup pendaftaran publik.</p>
          ) : (
            <p>Pendaftaran publik ditutup.</p>
          )}
          {!current.isOpen &&
            (current.allowedConsentVersions.length > 0 ? (
              <SelectField
                label="Versi persetujuan"
                value={version}
                onChange={(event) => setVersion(event.target.value)}
                choices={[
                  { value: "", label: "Pilih versi" },
                  ...current.allowedConsentVersions.map((value) => ({ value, label: value })),
                ]}
              />
            ) : (
              <p className="text-ink-soft">
                Pembukaan memerlukan teks persetujuan resmi dan Turnstile yang disetujui.
              </p>
            ))}
          {problem && (
            <p role="alert" className="text-danger">
              {problem}
            </p>
          )}
          <DialogActions onClose={close}>
            <Button
              busy={change.isPending}
              disabled={!current.isOpen && !current.allowedConsentVersions.includes(version)}
              onClick={save}
            >
              {current.isOpen ? "Tutup pendaftaran" : "Buka pendaftaran"}
            </Button>
          </DialogActions>
        </div>
      )}
    </Dialog>
  );
}
