import type { DashboardClients } from "@cic/contracts";
import { Link } from "react-router";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";

type Stage = DashboardClients["stages"][number];

/** Panjang batang dibandingkan dengan tahap yang paling ramai. Angkanya selalu tertulis. */
function StageRow({ stage: { key, label, total }, most }: { stage: Stage; most: number }) {
  return (
    <li>
      <Link
        to={{ pathname: "/app/klien", search: `?stage=${key}` }}
        className="grid min-h-11 grid-cols-[6.25rem_minmax(0,1fr)_2rem] items-center gap-2.5 rounded-control px-2 text-small hover:bg-canvas desktop:min-h-8 desktop:grid-cols-[9.5rem_minmax(0,1fr)_2.5rem]"
      >
        <span className="wrap-anywhere">{label}</span>{" "}
        <span aria-hidden="true" className="block h-2.5">
          {total > 0 && (
            <span
              className={`block h-full min-w-2.5 rounded-full ${key === "lost" ? "bg-accent" : "bg-brand"}`}
              style={{ width: `${(total / most) * 100}%` }}
            />
          )}
        </span>
        <span className="text-right font-bold tabular-nums">{total.toLocaleString("id-ID")}</span>
      </Link>
    </li>
  );
}

/** Jumlah klien di setiap tahap saat ini. Setiap baris membuka Data Klien dengan saringan tahapnya. */
export function ClientJourney({ stages }: { stages: Stage[] | undefined }) {
  const most = Math.max(1, ...(stages ?? []).map(({ total }) => total));
  const running = (stages ?? [])
    .filter(({ isOnBoard }) => isOnBoard)
    .reduce((sum, { total }) => sum + total, 0);
  return (
    <Panel title="Perjalanan klien">
      {!stages ? (
        <LoadingSkeleton rows={6} label="Memuat perjalanan klien…" />
      ) : stages.every(({ total }) => total === 0) ? (
        <p className="text-ink-soft">Belum ada klien. Jumlah per tahap tampil di sini.</p>
      ) : (
        <>
          <p className="mb-2 text-small text-ink-soft">
            {running.toLocaleString("id-ID")} klien berjalan
          </p>
          <ol className="-mx-2">
            {stages.map((stage) => (
              <StageRow key={stage.key} stage={stage} most={most} />
            ))}
          </ol>
        </>
      )}
    </Panel>
  );
}
