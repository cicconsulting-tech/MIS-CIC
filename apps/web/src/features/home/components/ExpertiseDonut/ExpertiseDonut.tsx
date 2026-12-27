import type { DashboardConsultants } from "@cic/contracts";
import { Link } from "react-router";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";
import { formatShare } from "@/lib/conversion";

/**
 * Palet donat prototipe. Beberapa warnanya mirip, jadi setiap potongan berjarak dan berlabel.
 * Namanya ditulis utuh: Tailwind membuang variabel yang tidak ditemukannya di kode.
 */
const COLORS = [
  "var(--color-chart-1)",
  "var(--color-chart-2)",
  "var(--color-chart-3)",
  "var(--color-chart-4)",
  "var(--color-chart-5)",
  "var(--color-chart-6)",
  "var(--color-chart-7)",
];
/** Netral, supaya Lainnya tidak terbaca sebagai satu expertise. */
const OTHERS_COLOR = "var(--color-line-strong)";
const GAP_DEGREES = 2;

type Slice = { id: string | null; label: string; total: number; color: string };

function slicesOf({ top, others }: DashboardConsultants["expertise"]): Slice[] {
  const slices: Slice[] = top.map(({ id, label, isActive, total }, index) => ({
    id,
    label: isActive ? label : `${label} (nonaktif)`,
    total,
    color: COLORS[index] ?? OTHERS_COLOR,
  }));
  if (others.categories === 0) return slices;
  const label = `Lainnya (${others.categories.toLocaleString("id-ID")} expertise)`;
  return [...slices, { id: null, label, total: others.assignments, color: OTHERS_COLOR }];
}

function coneOf(slices: Slice[], sum: number): string {
  const gap = slices.length > 1 ? GAP_DEGREES : 0;
  let from = 0;
  const parts = slices.map(({ total, color }) => {
    const until = from + (total / sum) * 360;
    const end = Math.max(from, until - gap);
    const part = `${color} ${from}deg ${end}deg, var(--color-surface) ${end}deg ${until}deg`;
    from = until;
    return part;
  });
  return `conic-gradient(${parts.join(", ")})`;
}

/**
 * Sebaran penetapan expertise konsultan yang bersedia. Keterangannya memuat semua angka di gambarnya,
 * dan jumlah orangnya ditulis terpisah karena satu orang bisa punya beberapa expertise.
 */
export function ExpertiseDonut({ consultants }: { consultants: DashboardConsultants | undefined }) {
  return (
    <Panel title="Expertise konsultan">
      {!consultants ? (
        <LoadingSkeleton rows={6} label="Memuat expertise konsultan…" />
      ) : consultants.available === 0 ? (
        <p className="text-ink-soft">Belum ada konsultan yang bersedia.</p>
      ) : consultants.expertise.assignments === 0 ? (
        <p className="text-ink-soft">
          {consultants.available.toLocaleString("id-ID")} konsultan bersedia, tetapi belum ada
          expertise di profilnya.
        </p>
      ) : (
        <Breakdown expertise={consultants.expertise} />
      )}
    </Panel>
  );
}

function Breakdown({ expertise }: { expertise: DashboardConsultants["expertise"] }) {
  const { assignments, consultants } = expertise;
  const slices = slicesOf(expertise);
  return (
    <>
      <p className="text-small">
        <b>{assignments.toLocaleString("id-ID")}</b> penetapan expertise dari{" "}
        <b>{consultants.toLocaleString("id-ID")}</b> konsultan bersedia
      </p>
      <p className="mb-3 text-small text-ink-soft">
        Setiap expertise dihitung sekali per konsultan, dan persentasenya dari semua penetapan.
      </p>
      <div className="flex items-center gap-5">
        <div
          aria-hidden="true"
          className="grid size-28 shrink-0 place-items-center rounded-full desktop:size-35"
          style={{ background: coneOf(slices, assignments) }}
        >
          <div className="size-[52%] rounded-full bg-surface" />
        </div>
        <ul className="min-w-0 text-small">
          {slices.map((slice) => (
            <li key={slice.id ?? "lainnya"}>
              <SliceLabel slice={slice} share={formatShare(slice.total, assignments)} />
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}

/** Lainnya bukan satu saringan, jadi bukan tautan. */
function SliceLabel({ slice, share }: { slice: Slice; share: string }) {
  const row = "flex min-h-11 items-center gap-2 desktop:min-h-7";
  const text = (
    <>
      <span
        aria-hidden="true"
        className="size-2.5 shrink-0 rounded-[3px]"
        style={{ background: slice.color }}
      />
      <span className="min-w-0 wrap-anywhere">
        {slice.label} · <b>{slice.total.toLocaleString("id-ID")}</b> ({share})
      </span>
    </>
  );
  if (slice.id === null) return <span className={row}>{text}</span>;
  return (
    <Link
      className={`${row} hover:underline`}
      to={{ pathname: "/app/konsultan", search: `?expertise=${slice.id}` }}
    >
      {text}
    </Link>
  );
}
