import type { DashboardClients, DashboardFollowUpList } from "@cic/contracts";
import { Link } from "react-router";
import { StatusBadge, type StatusTone } from "@/components/atoms/Badge";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";
import { formatDay } from "@/lib/calendar-day";

type Mine = NonNullable<DashboardClients["followUps"]>["mine"];
type GroupProps = {
  title: string;
  tone: StatusTone;
  list: DashboardFollowUpList;
  emptyMessage: string;
};

function Group({ title, tone, list: { total, items }, emptyMessage }: GroupProps) {
  return (
    <div>
      <h3 className="flex items-center gap-2 font-semibold">
        {title}{" "}
        <StatusBadge tone={total > 0 ? tone : "neutral"}>
          {total.toLocaleString("id-ID")}
        </StatusBadge>
      </h3>
      {items.length === 0 ? (
        <p className="mt-1 text-ink-soft">{emptyMessage}</p>
      ) : (
        <ul className="-mx-2 mt-1 divide-y divide-line">
          {items.map(({ clientId, code, businessName, stage, dueOn }) => (
            <li key={clientId}>
              <Link
                to={`/app/klien/${clientId}`}
                className="flex min-h-11 flex-col justify-center rounded-control px-2 py-2 hover:bg-canvas"
              >
                <span className="font-medium text-brand-strong wrap-anywhere">{businessName}</span>{" "}
                <span className="text-small text-ink-soft wrap-anywhere">
                  {code} · {stage} · Jatuh tempo {formatDay(dueOn)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {total > items.length && (
        <p className="mt-1 text-small text-ink-soft">
          Menampilkan {items.length} dari {total.toLocaleString("id-ID")}, yang paling lama lebih
          dulu.
        </p>
      )}
    </div>
  );
}

/** Follow up yang PIC-nya pengguna ini. Batas harinya dihitung server menurut WIB. */
export function MyFollowUps({ mine }: { mine: Mine | undefined }) {
  return (
    <Panel title="Follow up saya">
      {mine ? (
        <div className="flex flex-col gap-5">
          <Group
            title="Hari ini"
            tone="attention"
            list={mine.today}
            emptyMessage="Tidak ada yang jatuh tempo hari ini."
          />
          <Group
            title="Terlambat"
            tone="danger"
            list={mine.overdue}
            emptyMessage="Tidak ada yang terlambat."
          />
        </div>
      ) : (
        <LoadingSkeleton rows={6} label="Memuat follow up saya…" />
      )}
    </Panel>
  );
}
