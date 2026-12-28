import { useId, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { ClientDataGroups } from "@/components/organisms/ClientDataGroups";
import { isAccessError } from "@/session/private-data";
import { useDelegatedClient } from "../../api";

const NOTES = {
  closed: "Hanya bagian yang dibagikan Tim Pusat kepada Anda. Pembukaannya dicatat.",
  open: "Data ditutup otomatis lima menit sesudah dimuat.",
  expired: "Data ditutup otomatis sesudah lima menit. Buka lagi bila masih dibutuhkan.",
};

/** Dibuka hanya bila diminta, karena setiap pembukaan dicatat. */
export function DelegatedClientSection({ projectId }: { projectId: string }) {
  const titleId = useId();
  const [state, setState] = useState<"closed" | "open" | "expired">("closed");
  const open = state === "open";
  return (
    <section aria-labelledby={titleId} className="mt-6">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <h4 id={titleId} className="font-display font-bold text-brand">
          Data klien
        </h4>
        <Button
          variant="secondary"
          size="sm"
          aria-expanded={open}
          onClick={() => setState(open ? "closed" : "open")}
        >
          {open ? "Tutup data" : "Lihat data"}
        </Button>
      </div>
      <p role="status" className="mb-2.5 text-sm text-ink-soft">
        {NOTES[state]}
      </p>
      {open && <ClientData projectId={projectId} onExpire={() => setState("expired")} />}
    </section>
  );
}

function ClientData({ projectId, onExpire }: { projectId: string; onExpire: () => void }) {
  const client = useDelegatedClient(projectId, onExpire);
  if (client.isPending) return <LoadingSkeleton label="Memuat data klien…" rows={4} />;
  // Juga bila aksesnya dicabut selagi terbuka: data lamanya sudah dibuang dari cache.
  if (isAccessError(client.error))
    return (
      <EmptyState
        title="Tidak ada data klien yang dibagikan kepada Anda"
        description="Bila Anda membutuhkannya untuk proyek ini, minta Tim Pusat memberi akses."
      />
    );
  // Bila pemeriksaan ulang gagal, hak aksesnya tidak pasti: data lama tidak ditampilkan.
  if (client.isError) return <ErrorNotice error={client.error} onRetry={() => client.refetch()} />;
  return <ClientDataGroups groups={client.data.groups} />;
}
