import type { ClientDetail } from "@cic/contracts";
import { Link } from "react-router";
import { useCan } from "@/session/session";

const link = "inline-flex min-h-11 items-center font-medium text-brand underline";

/** Proyek milik klien ini, dan jalan membuatnya bila syaratnya sudah terpenuhi (Q-47). */
export function ClientProjects({ id, groups }: Pick<ClientDetail, "id" | "groups">) {
  const can = useCan();
  const { origin, system } = groups;
  if (!can("projects.read", "all") || !origin || !system) return null;
  const isEnded =
    origin.archivedAt !== null || origin.status === "completed" || origin.status === "lost";
  const isQualified = system.qualification === "qualified";
  return (
    <section aria-label="Proyek klien" className="mt-5 border-t border-line pt-4">
      <h4 className="mb-1 font-display font-bold text-brand">Proyek</h4>
      <p className="flex flex-wrap gap-x-5">
        <Link to={`/app/proyek?${new URLSearchParams({ klien: id })}`} className={link}>
          Lihat proyek klien ini
        </Link>
        {can("projects.manage", "all") && !isEnded && isQualified && (
          <Link to={`/app/proyek?${new URLSearchParams({ buat: origin.code })}`} className={link}>
            Buat proyek
          </Link>
        )}
      </p>
      {can("projects.manage", "all") && !isEnded && !isQualified && (
        <p className="text-small text-ink-soft">
          Proyek baru bisa dibuat sesudah kelayakan klien ini diisi Layak, lewat tombol Ubah.
        </p>
      )}
    </section>
  );
}
