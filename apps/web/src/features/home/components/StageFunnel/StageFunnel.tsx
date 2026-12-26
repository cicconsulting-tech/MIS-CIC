import type { DashboardClients } from "@cic/contracts";
import { Link } from "react-router";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";

type Stage = DashboardClients["stages"][number];

/** Panjang batang dibandingkan dengan tahap berjalan yang paling ramai. Angkanya selalu tertulis. */
function StageRow({ stage: { key, label, total }, most }: { stage: Stage; most: number }) {
  return (
    <li>
      <Link
        to={{ pathname: "/app/klien", search: `?stage=${key}` }}
        className="flex min-h-11 flex-col justify-center gap-1.5 rounded-control px-2 py-1.5 hover:bg-canvas"
      >
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 wrap-anywhere">{label}</span>{" "}
          <span className="font-semibold tabular-nums">{total.toLocaleString("id-ID")}</span>
        </span>
        <span aria-hidden="true" className="block h-1.5 rounded-sm bg-brand-soft">
          {total > 0 && (
            <span
              className="block h-full min-w-1 rounded-sm bg-brand"
              style={{ width: `${(total / most) * 100}%` }}
            />
          )}
        </span>
      </Link>
    </li>
  );
}

/** Jumlah klien di setiap tahap saat ini. Setiap baris membuka Data Klien dengan saringan tahapnya. */
export function StageFunnel({ stages }: { stages: Stage[] | undefined }) {
  const running = stages?.filter(({ isOnBoard }) => isOnBoard) ?? [];
  const finished = stages?.filter(({ isOnBoard }) => !isOnBoard) ?? [];
  const most = Math.max(1, ...running.map(({ total }) => total));
  const isEmpty = stages?.every(({ total }) => total === 0);
  return (
    <Panel title="Klien per tahap">
      {!stages ? (
        <LoadingSkeleton rows={6} label="Memuat klien per tahap…" />
      ) : isEmpty ? (
        <p className="text-ink-soft">Belum ada klien. Jumlah per tahap tampil di sini.</p>
      ) : (
        <>
          <p className="mb-2 text-small text-ink-soft">
            {running.reduce((sum, { total }) => sum + total, 0).toLocaleString("id-ID")} klien
            berjalan
          </p>
          <ol className="-mx-2 flex flex-col">
            {running.map((stage) => (
              <StageRow key={stage.key} stage={stage} most={most} />
            ))}
          </ol>
          <ul className="mt-3 flex flex-wrap gap-x-6 border-t border-line pt-2">
            {finished.map(({ key, label, total }) => (
              <li key={key}>
                <Link
                  className="link inline-flex min-h-11 items-center"
                  to={{ pathname: "/app/klien", search: `?stage=${key}` }}
                >
                  {label}: {total.toLocaleString("id-ID")}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}
