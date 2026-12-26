const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });

/**
 * Konversi Lead ke Akad. Tanpa klien sama sekali tampil tanda pisah, bukan 0% (PHASE_4_PLAN 2E).
 * Pembulatan tidak pernah menyebut 0% atau 100% bila sebenarnya bukan.
 */
export function formatConversion({ reached, total }: { reached: number; total: number }): string {
  if (total === 0) return "–";
  const isPartial = reached > 0 && reached < total;
  const share = reached / total;
  return percent.format(isPartial ? Math.min(0.999, Math.max(0.001, share)) : share);
}
