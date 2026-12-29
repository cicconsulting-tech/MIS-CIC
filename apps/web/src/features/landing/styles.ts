/** Gaya yang dipakai lebih dari satu bagian landing. Hanya token yang ada; tidak ada token baru. */

/** Jarak atas bawah setiap bagian, dan jarak gulir supaya judul tidak tertutup bilah atas. */
export const sectionClass = "relative scroll-mt-20 py-[clamp(56px,7vw,96px)]";

/** Latar biru tua untuk Dampak dan Kontak. Teks di atasnya memakai `on-brand`. */
export const nightClass =
  "bg-[linear-gradient(115deg,var(--color-ink),var(--color-brand)_60%,color-mix(in_srgb,var(--color-brand)_85%,var(--color-brand-bright)))] text-on-brand";

/** Kartu putih landing. */
export const cardClass = "rounded-panel border border-line bg-surface shadow-hover";

/**
 * Tombol ajakan oranye, dipasang pada `ButtonLink` utama. Lebih tua daripada gambar acuan supaya
 * teks putihnya terbaca (minimal 4,5:1; oranye `accent` hanya sekitar 2,9:1).
 */
export const ctaClass =
  "border-transparent bg-[linear-gradient(100deg,var(--color-accent-ink),color-mix(in_srgb,var(--color-accent-ink)_82%,var(--color-accent)))] shadow-[0_8px_20px_color-mix(in_srgb,var(--color-accent)_28%,transparent)] hover:brightness-92";
