import type { ReactNode } from "react";

/** Sedikit filter: satu baris, pencarian mengambil sisa ruang sampai batas yang nyaman dibaca. */
const fewFilters =
  "flex flex-wrap items-center gap-3 [&>select]:max-w-full desktop:[&>:first-child:not(select)]:max-w-md";

/**
 * Banyak filter: kolom sama lebar di desktop, pencarian dua kolom, dan baris terakhir tidak melar.
 * Di HP dua kolom, dengan pencarian selebar layar.
 */
const manyFilters =
  "grid grid-cols-2 gap-3 desktop:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] [&>select]:w-full [&>select]:min-w-0 [&>:not(select)]:col-span-2";

type Props = { children: ReactNode; manyFilters?: boolean };

/** Kotak di atas tabel untuk pencarian dan filter. Teksnya 14 px di desktop, 16 px di HP. */
export function Toolbar({ children, manyFilters: many = false }: Props) {
  return (
    <div
      className={`mb-4 rounded-card border border-line bg-surface p-3 desktop:[&_input]:text-sm desktop:[&_select]:px-2 desktop:[&_select]:text-sm ${many ? manyFilters : fewFilters}`}
    >
      {children}
    </div>
  );
}
