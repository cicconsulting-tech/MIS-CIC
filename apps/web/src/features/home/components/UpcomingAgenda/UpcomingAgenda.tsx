import type { AgendaItem, DashboardAgenda } from "@cic/contracts";
import { Link } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";
import { dayAfter, formatDay, formatWeekday } from "@/lib/calendar-day";

/** Tampilan satu jenis kegiatan. Jenis baru di kontrak wajib ditambahkan di sini. */
function lookOf(item: AgendaItem) {
  switch (item.kind) {
    case "follow_up":
      return {
        mark: "FU",
        dot: "bg-agenda-follow-up",
        title: `Follow up · ${item.businessName}`,
        detail: `PIC ${item.pic}`,
        to: `/app/klien/${item.clientId}`,
      };
  }
}

function AgendaRow({ item, isLate }: { item: AgendaItem; isLate: boolean }) {
  const { mark, dot, title, detail, to } = lookOf(item);
  return (
    <li>
      <Link
        to={to}
        className="grid min-h-11 grid-cols-[1.75rem_0.625rem_minmax(0,1fr)_auto] items-start gap-2.5 rounded-control px-1.5 py-2 hover:bg-canvas"
      >
        <span aria-hidden="true" className="text-small font-semibold">
          {mark}
        </span>
        <span aria-hidden="true" className={`mt-1.5 size-2.5 rounded-full ${dot}`} />
        <span className="min-w-0 wrap-anywhere">
          <span className="block font-semibold">{title}</span>{" "}
          <span className="block text-small text-ink-soft">
            {detail}
            {isLate && ` · Jatuh tempo ${formatDay(item.dueOn)}`}
          </span>
        </span>
        {isLate && <StatusBadge tone="attention">Lewat</StatusBadge>}
      </Link>
    </li>
  );
}

type SectionProps = { title: string; items: AgendaItem[]; total: number; isLate?: boolean };

function Section({ title, items, total, isLate = false }: SectionProps) {
  return (
    <section aria-label={title}>
      <h3
        className={`text-small font-semibold ${isLate ? "text-accent-ink" : "text-ink-soft"} uppercase tracking-wide`}
      >
        {title}
      </h3>
      <ul className="-mx-1.5">
        {items.map((item) => (
          <AgendaRow key={`${item.kind} ${item.id}`} item={item} isLate={isLate} />
        ))}
      </ul>
      {total > items.length && (
        <p className="text-small text-ink-soft">
          Menampilkan {items.length} dari {total.toLocaleString("id-ID")}.
        </p>
      )}
    </section>
  );
}

/** Kelompok per tanggal, menurut urutan dari server. */
function byDay(items: AgendaItem[]): [string, AgendaItem[]][] {
  const days = new Map<string, AgendaItem[]>();
  for (const item of items) days.set(item.dueOn, [...(days.get(item.dueOn) ?? []), item]);
  return [...days];
}

type Props = { agenda: DashboardAgenda | undefined; today: string | undefined };

/** Kegiatan yang lewat tenggat, hari ini, dan mendatang. Batas harinya dihitung server menurut WIB. */
export function UpcomingAgenda({ agenda, today }: Props) {
  if (!agenda || !today)
    return (
      <Panel title="Agenda terdekat">
        <LoadingSkeleton rows={6} label="Memuat agenda…" />
      </Panel>
    );
  const { overdue, today: now, upcoming, until } = agenda;
  const tomorrow = dayAfter(today);
  return (
    <Panel title="Agenda terdekat">
      <div className="flex flex-col gap-4">
        {overdue.total > 0 && (
          <Section
            title={`Lewat tenggat (${overdue.total.toLocaleString("id-ID")})`}
            items={overdue.items}
            total={overdue.total}
            isLate
          />
        )}
        {now.total > 0 && (
          <Section
            title={`Hari ini · ${formatWeekday(today)}`}
            items={now.items}
            total={now.total}
          />
        )}
        {byDay(upcoming.items).map(([day, items]) => (
          <Section
            key={day}
            title={`${day === tomorrow ? "Besok · " : ""}${formatWeekday(day)}`}
            items={items}
            total={items.length}
          />
        ))}
        {now.total === 0 && upcoming.total === 0 && (
          <p className="text-ink-soft">
            Tidak ada agenda dari hari ini sampai {formatWeekday(until)}.
          </p>
        )}
        {upcoming.total > upcoming.items.length && (
          <p className="text-small text-ink-soft">
            Menampilkan {upcoming.items.length} dari {upcoming.total.toLocaleString("id-ID")} agenda
            mendatang sampai {formatWeekday(until)}.
          </p>
        )}
      </div>
    </Panel>
  );
}
