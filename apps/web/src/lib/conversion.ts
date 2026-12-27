const percent = new Intl.NumberFormat("id-ID", { style: "percent", maximumFractionDigits: 1 });

/**
 * Bagian dari keseluruhan. Tanpa pembagi tampil tanda pisah, bukan 0%. Pembulatan tidak pernah
 * menyebut 0% atau 100% bila sebenarnya bukan.
 */
export function formatShare(part: number, whole: number): string {
  if (whole === 0) return "–";
  const isPartial = part > 0 && part < whole;
  const share = part / whole;
  return percent.format(isPartial ? Math.min(0.999, Math.max(0.001, share)) : share);
}

/** Konversi Lead ke Akad (PHASE_4_PLAN 2E). */
export const formatConversion = ({ reached, total }: { reached: number; total: number }) =>
  formatShare(reached, total);
