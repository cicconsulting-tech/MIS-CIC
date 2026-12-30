import { TURNSTILE_ACTIONS } from "@cic/contracts";
import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SelectField } from "@/components/molecules/FormField";
import { useToast } from "@/components/molecules/Toast";
import { TurnstileWidget } from "@/components/molecules/TurnstileWidget";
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
  const [token, setToken] = useState("");
  const [challenge, setChallenge] = useState(0);
  /** Token hanya berlaku sekali, jadi setiap percobaan memakai challenge baru. */
  const renew = () => {
    setToken("");
    setChallenge((value) => value + 1);
  };
  const close = () => {
    if (!change.isPending) onClose();
  };
  const current = policy.data;
  const canOpen = !!current?.allowedConsentVersions.includes(version) && token !== "";

  async function save() {
    if (!current || (!current.isOpen && !canOpen)) return;
    setProblem(null);
    try {
      await change.mutateAsync(
        current.isOpen
          ? { isOpen: false, version: current.version }
          : {
              isOpen: true,
              version: current.version,
              consentVersion: version,
              turnstileToken: token,
            },
      );
      if (!change.isCurrent()) return;
      // Tetap di sini, supaya pesan dan status barunya terbaca: menutup dialog memuat ulang halaman.
      toast(current.isOpen ? "Pendaftaran ditutup." : "Pendaftaran dibuka.");
      renew();
    } catch (error) {
      renew();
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
          {!current.isOpen && current.turnstileSiteKey && version && (
            <TurnstileWidget
              key={challenge}
              sitekey={current.turnstileSiteKey}
              action={TURNSTILE_ACTIONS.openGate}
              misconfigured="Site key Turnstile tidak dikenal, atau alamat ini belum diizinkan di widget-nya. Periksa widget di Cloudflare."
              onToken={setToken}
              onRetry={renew}
            />
          )}
          {problem && (
            <p role="alert" className="text-danger">
              {problem}
            </p>
          )}
          <DialogActions onClose={close}>
            <Button busy={change.isPending} disabled={!current.isOpen && !canOpen} onClick={save}>
              {current.isOpen ? "Tutup pendaftaran" : "Buka pendaftaran"}
            </Button>
          </DialogActions>
        </div>
      )}
    </Dialog>
  );
}
