import { useEffect, useState } from "react";
import type { LandingMap } from "../../landing.types";

type Shape = { codes: string[]; name: string; d: string; label: [number, number] };
type Geometry = { viewBox: string; shapes: Shape[] };

/**
 * Membaca berkas SVG peta (lihat docs/07-prototype/indonesia-map/INDONESIA_MAP.md). Setiap `path`
 * membawa `data-code` (kode provinsi dua digit, sama dengan `provinces.code`), `data-also` (kode
 * provinsi pemekaran yang ada di dalam bentuk itu), `data-name`, dan `data-label` (titik angka).
 * Isi berkas tidak pernah disisipkan sebagai HTML; hanya atribut yang dibaca.
 */
export function parseMap(text: string): Geometry | undefined {
  const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
  const viewBox = svg.getAttribute("viewBox");
  if (svg.localName !== "svg" || !viewBox) return undefined;
  const shapes = [...svg.querySelectorAll("path[data-code]")].map((path): Shape => {
    const [x = 0, y = 0] = (path.getAttribute("data-label") ?? "").split(",").map(Number);
    return {
      codes: [
        path.getAttribute("data-code") ?? "",
        ...(path.getAttribute("data-also") ?? "").split(" "),
      ].filter(Boolean),
      name: path.getAttribute("data-name") ?? "",
      d: path.getAttribute("d") ?? "",
      label: [x, y],
    };
  });
  return shapes.length ? { viewBox, shapes } : undefined;
}

const expandedProvinces: Readonly<Record<string, string>> = {
  "93": "Papua Selatan",
  "94": "Papua Tengah",
  "95": "Papua Pegunungan",
  "96": "Papua Barat Daya",
};

function provincesFor(shape: Shape) {
  return [shape.name, ...shape.codes.slice(1).map((code) => expandedProvinces[code] ?? "")];
}

function fill(count: number, max: number) {
  if (!count) return "color-mix(in srgb, var(--color-chart-6) 45%, var(--color-surface))";
  return `color-mix(in srgb, var(--color-brand) ${Math.round(55 + (count / max) * 45)}%, var(--color-brand-bright))`;
}

export function ConsultantMap({
  map,
  counts,
  provinces,
  selected,
  onSelect,
  onBrowse,
}: {
  map?: LandingMap | undefined;
  counts: ReadonlyMap<string, number>;
  provinces: readonly string[];
  selected: string;
  onSelect: (name: string) => void;
  onBrowse: () => void;
}) {
  const source = map?.url;
  const [result, setResult] = useState<{ source: string; geometry: Geometry | undefined }>();

  useEffect(() => {
    if (!source) return;
    const controller = new AbortController();
    fetch(source, { signal: controller.signal })
      .then((response) => (response.ok ? response.text() : ""))
      .then((value) => {
        if (!controller.signal.aborted) setResult({ source, geometry: parseMap(value) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ source, geometry: undefined });
      });
    return () => controller.abort();
  }, [source]);

  const loading = Boolean(source && result?.source !== source);
  const geometry = result?.source === source ? result?.geometry : undefined;
  const shapes = (geometry?.shapes ?? []).map((shape) => {
    const names = provincesFor(shape);
    const keys = shape.codes.map((code, index) =>
      provinces.includes(code) ? code : (names[index] ?? code),
    );
    return {
      ...shape,
      keys,
      count: keys.reduce((sum, key) => sum + (counts.get(key) ?? 0), 0),
    };
  });
  const max = Math.max(1, ...shapes.map(({ count }) => count));
  // Tanpa profil tidak ada yang bisa dipilih, dan "0 konsultan" belum tentu benar.
  const isEmpty = provinces.length === 0;

  return (
    <>
      <div className="flex flex-1 flex-col items-start justify-center rounded-card bg-[radial-gradient(ellipse_at_center,var(--color-surface),var(--color-canvas))] px-2 pt-4 sm:px-4 sm:pt-6">
        {geometry ? (
          <svg
            className="block h-auto w-full"
            viewBox={geometry.viewBox}
            role={isEmpty ? "img" : "group"}
            aria-label={
              isEmpty ? "Peta provinsi Indonesia" : "Peta interaktif konsultan per provinsi"
            }
          >
            {shapes.map(({ codes, name, keys, d, label: [x, y], count }) => {
              const available = keys.filter((province) => provinces.includes(province));
              const active = keys.includes(selected);
              const description = isEmpty ? name : `${name}: ${count} konsultan`;
              const activate = () => {
                const onlyProvince = available[0];
                if (available.length === 1 && onlyProvince) onSelect(onlyProvince);
                else onBrowse();
              };
              return (
                <g key={codes[0]}>
                  {available.length > 0 ? (
                    // biome-ignore lint/a11y/useSemanticElements: Kontrol berbentuk provinsi berada di dalam SVG.
                    <g
                      role="button"
                      tabIndex={0}
                      aria-pressed={active}
                      aria-label={
                        available.length > 1
                          ? `${description}. Pilih provinsi di wilayah ini`
                          : description
                      }
                      onClick={activate}
                      onKeyDown={(event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          activate();
                        }
                      }}
                      className="group cursor-pointer"
                    >
                      <title>{description}</title>
                      <path
                        d={d}
                        style={{ fill: fill(count, max) }}
                        className={`[stroke-linejoin:round] group-hover:stroke-2 group-hover:stroke-brand-bright group-focus-visible:stroke-3 group-focus-visible:stroke-accent-ink ${active ? "stroke-3 stroke-accent-ink" : "stroke-surface stroke-1"}`}
                      />
                      {(count > 0 || active) && (
                        <g transform={`translate(${x} ${y})`}>
                          <path
                            d="M0 1C-3-3-11-9-11-16a11 11 0 0 1 22 0C11-9 3-3 0 1Z"
                            className={
                              active
                                ? "fill-accent-ink stroke-surface stroke-2"
                                : "fill-brand-bright stroke-surface stroke-2"
                            }
                          />
                          <circle cy="-16" r="3.6" className="fill-surface" />
                        </g>
                      )}
                    </g>
                  ) : (
                    <path
                      d={d}
                      style={{ fill: fill(count, max) }}
                      className="stroke-surface stroke-1"
                    >
                      <title>{description}</title>
                    </path>
                  )}
                </g>
              );
            })}
          </svg>
        ) : (
          <div
            role="status"
            className="grid aspect-[992/376] place-items-center p-4 text-center text-sm text-ink-soft"
          >
            {loading ? "Memuat peta provinsi…" : "Peta belum dapat ditampilkan."}
          </div>
        )}
        {geometry && !isEmpty && (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-control border border-line bg-surface px-2.5 py-1.5 text-xs text-ink-soft shadow-hover">
            <span>Sedikit</span>
            <span
              aria-hidden="true"
              className="h-2 w-20 rounded-full bg-[linear-gradient(90deg,var(--color-brand-soft),var(--color-brand))]"
            />
            <span>Banyak</span>
          </div>
        )}
      </div>
      {map && (
        <p className="px-2 pt-2 text-xs text-ink-soft">
          {map.credit}{" "}
          <a className="underline" href={map.creditHref}>
            Lisensi
          </a>
        </p>
      )}
    </>
  );
}
