import type { SignedInDevice } from "@cic/contracts";
import { useState } from "react";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useToast } from "@/components/molecules/Toast";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { ConfirmDialog } from "@/components/organisms/Dialog";
import { ApiError } from "@/lib/api-client";
import { ACTOR_MISMATCH_MESSAGE, isActorMismatch } from "@/session/private-data";
import { useDevices } from "./api";

const time = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});
const date = (at: number) => `${time.format(at)} WIB`;
const label = ({ browser, os }: SignedInDevice) =>
  [browser, os].filter(Boolean).join(" / ") || "Tidak diketahui";

export default function DevicesPage() {
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState<SignedInDevice | null>(null);
  const [endingAll, setEndingAll] = useState(false);
  const { sessions, revoke, revokeAll } = useDevices(page);
  const toast = useToast();

  async function confirm() {
    if (!target || target.current || revoke.isPending) return;
    try {
      await revoke.mutateAsync(target.id);
      toast("Sesi perangkat telah diakhiri.");
    } catch (error) {
      // Galat lain tampil di atas tabel lewat `revoke.error`.
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
    }
    setTarget(null);
  }

  async function confirmAll() {
    if (revokeAll.isPending) return;
    try {
      await revokeAll.mutateAsync(undefined);
    } catch (error) {
      // Galat lain tampil di atas tabel lewat `revokeAll.error`.
      if (isActorMismatch(error)) toast(ACTOR_MISMATCH_MESSAGE, { forAnyOwner: true });
    }
    setEndingAll(false);
  }

  const columns: Column<SignedInDevice>[] = [
    { header: "Perangkat", cell: (row) => <span className="font-medium">{label(row)}</span> },
    { header: "Masuk", cell: (row) => date(row.createdAt) },
    { header: "Aktivitas tercatat", cell: (row) => date(row.lastSeenAt) },
    {
      header: "Sesi",
      cell: (row) =>
        row.current ? (
          <StatusBadge tone="info">Sesi ini</StatusBadge>
        ) : (
          <Button
            size="sm"
            variant="secondary"
            aria-label={`Akhiri sesi ${label(row)}, masuk ${date(row.createdAt)}`}
            disabled={revoke.isPending || sessions.isFetching}
            onClick={() => {
              revoke.reset();
              revokeAll.reset();
              setTarget(row);
            }}
          >
            Akhiri sesi
          </Button>
        ),
    },
  ];

  return (
    <>
      <PageHeader
        title="Perangkat masuk"
        description="Setiap baris menunjukkan satu sesi aktif. Nama browser dan sistem operasi berasal dari laporan browser dan tidak memverifikasi identitas perangkat."
        actions={
          <Button
            variant="secondary"
            disabled={revoke.isPending || revokeAll.isPending}
            onClick={() => {
              revoke.reset();
              revokeAll.reset();
              setEndingAll(true);
            }}
          >
            Keluar dari semua perangkat
          </Button>
        }
      />
      <p className="mb-4 text-sm text-ink-soft">
        Aktivitas dicatat saat masuk, lalu paling cepat 15 menit setelah catatan sebelumnya. Untuk
        mengakhiri sesi ini, pilih Keluar.
      </p>
      {revoke.error &&
        (revoke.error instanceof ApiError && revoke.error.status === 404 ? (
          <p role="status" className="mb-4">
            Sesi tidak ditemukan atau sudah berakhir.
          </p>
        ) : (
          <ErrorNotice error={revoke.error} />
        ))}
      {revokeAll.error && <ErrorNotice error={revokeAll.error} />}
      <DataTable
        caption="Sesi aktif saya"
        query={sessions}
        columns={columns}
        emptyMessage="Tidak ada sesi aktif."
        onPageChange={(value) => setPage(Number(value))}
      />
      {target && (
        <ConfirmDialog
          title="Akhiri sesi perangkat?"
          message={`${label(target)}, masuk ${date(target.createdAt)}. Pengguna sesi ini harus masuk kembali untuk mengakses aplikasi.`}
          confirmLabel="Akhiri sesi"
          busy={revoke.isPending}
          onClose={() => {
            if (!revoke.isPending) setTarget(null);
          }}
          onConfirm={confirm}
        />
      )}
      {endingAll && (
        <ConfirmDialog
          title="Keluar dari semua perangkat?"
          message="Semua sesi Anda diakhiri, termasuk yang sedang Anda pakai. Anda perlu masuk kembali di setiap perangkat."
          confirmLabel="Keluar dari semua"
          busy={revokeAll.isPending}
          onClose={() => {
            if (!revokeAll.isPending) setEndingAll(false);
          }}
          onConfirm={confirmAll}
        />
      )}
    </>
  );
}
