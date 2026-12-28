import type { FullMember } from "@cic/contracts";
import { useToast } from "@/components/molecules/Toast";
import { ConfirmDialog } from "@/components/organisms/Dialog";
import { ApiError } from "@/lib/api-client";
import { useIsOpen } from "@/lib/use-is-open";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useChangeMemberStatus } from "../../api";

function problemOf(error: unknown): string {
  if (!(error instanceof ApiError)) return "Terjadi kesalahan. Coba lagi.";
  return error.code === "STALE_VERSION"
    ? "Member ini baru saja berubah. Data terbaru sudah dimuat; periksa, lalu coba lagi."
    : error.message;
}

type Props = {
  /** Keadaannya saat tombolnya ditekan, supaya perubahan orang lain tidak tertimpa diam-diam. */
  member: FullMember;
  onProblem: (message: string) => void;
  onClose: () => void;
};

export function MemberStatusDialog({ member, onProblem, onClose }: Props) {
  const { id, name, version, status } = member;
  const change = useChangeMemberStatus();
  const toast = useToast();
  const isOpen = useIsOpen();
  const disables = status === "active";

  async function run() {
    try {
      await change.mutateAsync({ id, version, action: disables ? "disable" : "enable" });
      if (!change.isCurrent()) return;
      toast(disables ? "Member dinonaktifkan." : "Member diaktifkan kembali.");
    } catch (error) {
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
      else if (!change.isCurrent()) return;
      else if (isOpen.current) onProblem(problemOf(error));
      else toast("Status member belum pasti tersimpan. Periksa lagi daftarnya.");
    }
    if (isOpen.current) onClose();
  }

  return (
    <ConfirmDialog
      title={`${disables ? "Nonaktifkan" : "Aktifkan"} ${name}?`}
      message={
        disables
          ? "Ia langsung keluar dari semua perangkat dan tidak bisa masuk sampai diaktifkan lagi. Datanya tetap tersimpan."
          : "Ia bisa masuk lagi lewat Google. Sesi lamanya tetap berakhir."
      }
      confirmLabel={disables ? "Nonaktifkan" : "Aktifkan"}
      variant={disables ? "danger" : "primary"}
      busy={change.isPending}
      onConfirm={run}
      onClose={() => !change.isPending && onClose()}
    />
  );
}
