import { ArrowRight, Users } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/atoms/Button";
import { Select } from "@/components/atoms/Select";
import type { ConsultantDirectory, ConsultantProfile } from "../../landing.types";
import { cardClass, ctaClass, sectionClass } from "../../styles";
import { IconTile } from "../IconTile";
import { SectionHeading } from "../SectionHeading";
import { ConsultantCard } from "./ConsultantCard";
import { ConsultantMap } from "./ConsultantMap";

const FIRST_CARDS = 8;
const MORE_CARDS = 24;

/** Fixture saat ini memakai format "Kota, Provinsi" atau nama provinsi saja. */
function provinceOf(place: string) {
  return place.slice(place.lastIndexOf(",") + 1).trim();
}

function regionOf(person: ConsultantProfile) {
  if (person.province) return person.province;
  const name = provinceOf(person.place);
  return { code: name, name };
}

function ConsultantSectionFrame({ children }: { children: ReactNode }) {
  return (
    <section
      id="konsultan"
      aria-labelledby="konsultan-title"
      className={`${sectionClass} bg-[linear-gradient(135deg,var(--color-surface),var(--color-canvas))]`}
    >
      <div className="container-landing">
        <SectionHeading
          id="konsultan-title"
          eyebrow="KONSULTAN KAMI"
          title="Jaringan Konsultan di Seluruh Indonesia"
        />
        {children}
      </div>
    </section>
  );
}

export function ConsultantSection({
  directory,
  children,
}: {
  directory: ConsultantDirectory;
  /** Keterangan di sebelah peta, pengganti ranking dan saringan selama belum ada profil. */
  children?: ReactNode;
}) {
  const [expertise, setExpertise] = useState("");
  const [province, setProvince] = useState("");
  const [cardLimit, setCardLimit] = useState(FIRST_CARDS);
  const provinceSelect = useRef<HTMLSelectElement>(null);
  const regions = new Map(
    directory.people.map((person) => {
      const { code, name } = regionOf(person);
      return [code, name];
    }),
  );
  const provinces = [...regions]
    .filter(([code]) => code)
    .sort(([, a], [, b]) => a.localeCompare(b, "id"));
  const matchingExpertise = directory.people.filter(
    (person) => !expertise || person.expertise.includes(expertise),
  );
  // Hitung dari direktori yang sama supaya angka peta dan ranking cocok dengan hasil filter.
  const counts = new Map<string, number>();
  for (const person of matchingExpertise) {
    const { code } = regionOf(person);
    if (code) counts.set(code, (counts.get(code) ?? 0) + 1);
  }
  const ranking = [...counts].sort(
    ([left, a], [right, b]) =>
      b - a || (regions.get(left) ?? left).localeCompare(regions.get(right) ?? right, "id"),
  );
  const topRegions = ranking.slice(0, 6);
  const shown = matchingExpertise.filter(
    (person) => !province || regionOf(person).code === province,
  );
  const hasFilters = Boolean(expertise || province);

  const isEmpty = directory.people.length === 0;

  function chooseExpertise(name: string) {
    setExpertise(name);
    setCardLimit(FIRST_CARDS);
  }

  function chooseProvince(code: string) {
    setProvince(code);
    setCardLimit(FIRST_CARDS);
  }

  function toggleProvince(code: string) {
    chooseProvince(province === code ? "" : code);
  }

  function resetFilters() {
    chooseExpertise("");
    chooseProvince("");
    provinceSelect.current?.focus();
  }

  return (
    <ConsultantSectionFrame>
      <div className="mt-8 grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <div className={`${cardClass} flex min-w-0 flex-col p-2.5`}>
          <ConsultantMap
            map={directory.map}
            counts={counts}
            provinces={provinces.map(([code]) => code)}
            selected={province}
            onSelect={toggleProvince}
            onBrowse={() => provinceSelect.current?.focus()}
          />
        </div>
        {isEmpty ? (
          <div
            className={`${cardClass} flex flex-col items-center justify-center gap-4 p-6 text-center text-balance text-ink-soft`}
          >
            <IconTile icon={Users} size="lg" />
            {children}
          </div>
        ) : (
          <div className={`${cardClass} flex flex-col p-4 sm:p-5`}>
            <h3 className="font-display text-lg font-bold text-ink">Daerah Terbanyak</h3>
            <p className="mt-1 text-small text-ink-soft">Dihitung dari profil di direktori ini.</p>
            <div className="mt-2 mb-4">
              {topRegions.map(([code, count]) => (
                <button
                  key={code}
                  type="button"
                  aria-label={`${regions.get(code)}: ${count} konsultan dalam ranking`}
                  aria-pressed={province === code}
                  onClick={() => toggleProvince(code)}
                  className="grid min-h-11 w-full cursor-pointer grid-cols-[1fr_auto] items-center gap-x-3 rounded-control px-2 py-1.5 text-left text-sm hover:bg-canvas aria-pressed:bg-brand-soft aria-pressed:font-semibold aria-pressed:text-brand focus-visible:outline-brand"
                >
                  <span>{regions.get(code)}</span>
                  <span className="tabular-nums">{count}</span>
                  <span
                    aria-hidden="true"
                    className="col-span-full h-1.5 overflow-hidden rounded-full bg-brand-soft"
                  >
                    <span
                      className="block h-full rounded-full bg-[linear-gradient(90deg,var(--color-brand-bright),var(--color-brand))]"
                      style={{ width: `${(count / (topRegions[0]?.[1] ?? 1)) * 100}%` }}
                    />
                  </span>
                </button>
              ))}
              {topRegions.length === 0 && (
                <p className="px-2 py-3 text-sm text-ink-soft">
                  Belum ada daerah untuk spesialisasi ini.
                </p>
              )}
            </div>
            <Button
              className={`mt-auto w-full ${ctaClass}`}
              onClick={() => provinceSelect.current?.focus()}
            >
              Pilih provinsi <ArrowRight aria-hidden="true" className="size-4" />
            </Button>
          </div>
        )}
      </div>
      {!isEmpty && (
        <>
          <fieldset className="mt-6 flex flex-wrap justify-center gap-2">
            <legend className="mx-auto mb-2 text-sm font-medium text-ink">Spesialisasi</legend>
            {["", ...directory.expertise].map((name) => (
              <Button
                key={name}
                size="mini"
                className="rounded-full! px-3.5"
                variant={expertise === name ? "primary" : "secondary"}
                aria-pressed={expertise === name}
                onClick={() => chooseExpertise(name)}
              >
                {name || "Semua"}
              </Button>
            ))}
          </fieldset>
          <div className="mt-3 flex flex-wrap items-end justify-center gap-2.5">
            <label
              htmlFor="consultant-province"
              className="grid min-w-0 gap-1 text-sm font-medium text-ink"
            >
              Provinsi
              <Select
                id="consultant-province"
                ref={provinceSelect}
                className="w-full max-w-full sm:w-60"
                choices={[
                  { value: "", label: "Semua provinsi" },
                  ...provinces.map(([value, label]) => ({ value, label })),
                ]}
                value={province}
                onChange={(event) => chooseProvince(event.currentTarget.value)}
              />
            </label>
            <Button variant="secondary" size="base" disabled={!hasFilters} onClick={resetFilters}>
              Reset filter
            </Button>
          </div>
          <p role="status" className="mt-5 text-center text-small text-ink-soft">
            {shown.length > cardLimit
              ? `Menampilkan ${cardLimit} dari ${shown.length} profil.`
              : shown.length > 0
                ? `${shown.length} profil ditemukan.`
                : "Tidak ada profil yang cocok."}
          </p>
          {shown.length > 0 && (
            <ul
              aria-label="Profil konsultan"
              className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
            >
              {shown.slice(0, cardLimit).map((person) => (
                <ConsultantCard
                  key={person.publicId ?? `${person.name}-${person.place}`}
                  person={person}
                />
              ))}
            </ul>
          )}
          {shown.length > cardLimit && (
            <div className="mt-4 flex justify-center">
              <Button
                variant="secondary"
                size="base"
                onClick={() => setCardLimit((current) => current + MORE_CARDS)}
              >
                Tampilkan lebih banyak
              </Button>
            </div>
          )}
          <p className="mt-5 text-center text-small text-ink-soft">{directory.note}</p>
        </>
      )}
    </ConsultantSectionFrame>
  );
}
