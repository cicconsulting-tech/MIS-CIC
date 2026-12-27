import type { DashboardClients } from "@cic/contracts";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";
import { formatDay } from "@/lib/calendar-day";

type Mine = NonNullable<DashboardClients["followUps"]>["mine"];

function Figure({ label, value, tone }: { label: string; value: number; tone: string }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-control bg-canvas p-3">
      <dt className="text-small text-ink-soft">{label}</dt>
      <dd className={`figure-value ${value > 0 ? tone : "text-ink"}`}>
        {value.toLocaleString("id-ID")}
      </dd>
    </div>
  );
}

/**
 * Tanggung jawab pengguna ini dalam dua angka, dan satu pintasan ke yang paling lama jatuh tempo.
 * Daftarnya sengaja tidak ada: itu tugas Agenda terdekat. Batas harinya dihitung server menurut WIB.
 */
export function MyFollowUps({ mine }: { mine: Mine | undefined }) {
  return (
    <Panel title="Follow up saya">
      {!mine ? (
        <LoadingSkeleton rows={3} label="Memuat follow up saya…" />
      ) : mine.next === null ? (
        <p className="text-ink-soft">
          Tidak ada follow up Anda yang jatuh tempo hari ini atau lewat tenggat.
        </p>
      ) : (
        <>
          <dl className="flex gap-3">
            <Figure label="Hari ini" value={mine.today} tone="text-accent-ink" />
            <Figure label="Lewat tenggat" value={mine.overdue} tone="text-danger" />
          </dl>
          <Link
            to={`/app/klien/${mine.next.clientId}`}
            className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-control border border-line-strong px-3 py-2 hover:border-ink hover:bg-canvas"
          >
            <span className="min-w-0 wrap-anywhere">
              <span className="block text-small text-ink-soft">
                {mine.overdue > 0 ? "Paling lama lewat tenggat" : "Berikutnya hari ini"}
              </span>{" "}
              <span className="block font-semibold text-brand-strong">
                {mine.next.businessName}
              </span>{" "}
              <span className="block text-small text-ink-soft">
                {mine.next.code} · {mine.next.stage} · Jatuh tempo {formatDay(mine.next.dueOn)}
              </span>
            </span>
            <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-brand" />
          </Link>
        </>
      )}
    </Panel>
  );
}
