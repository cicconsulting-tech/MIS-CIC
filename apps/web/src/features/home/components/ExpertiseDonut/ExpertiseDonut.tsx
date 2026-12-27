import type { DashboardConsultants } from "@cic/contracts";
import { Link } from "react-router";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { Panel } from "@/components/molecules/Panel";

type Expertise = DashboardConsultants["expertise"][number];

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
const GAP_DEGREES = 2;

/** Yang tidak kebagian warna digabung, supaya tidak ada dua potongan berwarna sama. */
function slicesOf(expertise: Expertise[]): { id: string | null; label: string; total: number }[] {
  if (expertise.length <= COLORS.length) return expertise;
  const shown = expertise.slice(0, COLORS.length - 1);
  const rest = expertise.slice(COLORS.length - 1);
  const total = rest.reduce((sum, item) => sum + item.total, 0);
  return [...shown, { id: null, label: `${rest.length} lainnya`, total }];
}

function coneOf(slices: { total: number }[]): string {
  const sum = slices.reduce((all, { total }) => all + total, 0);
  const gap = slices.length > 1 ? GAP_DEGREES : 0;
  let from = 0;
  const parts = slices.map(({ total }, index) => {
    const until = from + (total / sum) * 360;
    const end = Math.max(from, until - gap);
    const part = `${COLORS[index]} ${from}deg ${end}deg, var(--color-surface) ${end}deg ${until}deg`;
    from = until;
    return part;
  });
  return `conic-gradient(${parts.join(", ")})`;
}

/** Sebaran expertise konsultan yang bersedia. Keterangannya memuat semua angka di gambarnya. */
export function ExpertiseDonut({ expertise }: { expertise: Expertise[] | undefined }) {
  const slices = slicesOf(expertise ?? []);
  return (
    <Panel title="Expertise konsultan">
      {!expertise ? (
        <LoadingSkeleton rows={6} label="Memuat expertise konsultan…" />
      ) : slices.length === 0 ? (
        <p className="text-ink-soft">Belum ada konsultan yang bersedia.</p>
      ) : (
        <>
          <p className="mb-3 text-small text-ink-soft">
            Konsultan yang bersedia. Satu orang bisa punya beberapa expertise.
          </p>
          <div className="flex items-center gap-5">
            <div
              aria-hidden="true"
              className="grid size-28 shrink-0 place-items-center rounded-full desktop:size-35"
              style={{ background: coneOf(slices) }}
            >
              <div className="size-[52%] rounded-full bg-surface" />
            </div>
            <ul className="min-w-0 text-small">
              {slices.map(({ id, label, total }, index) => {
                const text = (
                  <>
                    <span
                      aria-hidden="true"
                      className="size-2.5 shrink-0 rounded-[3px]"
                      style={{ background: COLORS[index] }}
                    />
                    <span className="min-w-0 wrap-anywhere">
                      {label} · <b>{total.toLocaleString("id-ID")}</b>
                    </span>
                  </>
                );
                const row = "flex min-h-11 items-center gap-2 desktop:min-h-7";
                return (
                  <li key={id ?? "lainnya"}>
                    {id === null ? (
                      <span className={row}>{text}</span>
                    ) : (
                      <Link
                        className={`${row} hover:underline`}
                        to={{ pathname: "/app/konsultan", search: `?expertise=${id}` }}
                      >
                        {text}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </>
      )}
    </Panel>
  );
}
