import { logoMark } from "./logo";

type Props = {
  /**
   * `full`: logo 38 px dengan nama (prototipe `.brand`: jarak 10 px, nama 17 px, sub 10 px dengan
   * jarak huruf 0,08em). Dipakai menu samping dashboard, halaman masuk, dan landing page.
   * `mark`: logo 32 px saja (prototipe `.mbrand`) untuk header dashboard di HP.
   * `large`: logo 64 px dengan nama, untuk halaman masuk.
   */
  variant?: "full" | "mark" | "large";
  /** Landing page: di 860 px ke bawah hanya logo yang tampil, seperti prototipe. */
  collapse?: boolean;
  /** `light`: nama putih untuk latar gelap (footer landing). Hanya berlaku pada `full`. */
  tone?: "brand" | "light";
};

/**
 * Merek CORe ISEC. Logo resmi dipakai apa adanya (persegi, tidak diregangkan). Pada `full`, logo
 * bersifat hiasan (`alt=""`) karena namanya tertulis; pada `mark`, logo membawa nama merek.
 * Warna "CONSULTING" memakai `accent-ink` sesuai V-03.
 */
export function Brand({ variant = "full", collapse = false, tone = "brand" }: Props) {
  if (variant === "mark") {
    return (
      <img
        src={logoMark.small}
        alt="CORe ISEC Consulting"
        width={32}
        height={32}
        className="block size-8 shrink-0"
      />
    );
  }
  if (variant === "large") {
    return (
      <span className="flex items-center gap-4">
        <img src={logoMark.small} alt="" width={64} height={64} className="size-16 shrink-0" />
        <span className="block font-display">
          <span className="block text-[1.75rem] leading-none font-extrabold tracking-[-0.01em] text-brand">
            CORe ISEC
          </span>
          <span className="mt-1.5 block text-base leading-none font-bold tracking-[0.08em] text-accent-ink">
            CONSULTING
          </span>
        </span>
      </span>
    );
  }
  return (
    <span className="flex items-center gap-2.5">
      <img src={logoMark.small} alt="" width={38} height={38} className="size-9.5 shrink-0" />
      <span
        className={
          collapse ? "block font-sans text-body max-desktop:hidden" : "block font-sans text-body"
        }
      >
        <span
          className={`block font-display text-[17px] leading-none font-extrabold tracking-[-0.01em] ${tone === "light" ? "text-on-brand" : "text-brand"}`}
        >
          CORe ISEC
        </span>
        <span
          className={`font-display text-[10px] font-bold tracking-[0.08em] ${tone === "light" ? "text-chart-5" : "text-accent-ink"}`}
        >
          CONSULTING
        </span>
      </span>
    </span>
  );
}
