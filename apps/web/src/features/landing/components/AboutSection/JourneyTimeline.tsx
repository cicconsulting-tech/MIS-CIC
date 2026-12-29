import type { LandingStep } from "../../landing.types";

/** Makin akhir tahapnya, makin tua birunya: dari `brand-strong` sampai mendekati `ink`. */
const shade = (index: number, count: number) =>
  `color-mix(in srgb, var(--color-ink) ${Math.round((index / Math.max(1, count - 1)) * 60)}%, var(--color-brand-strong))`;

/**
 * Alur layanan bernomor: mendatar di layar lebar, menurun di 860 px ke bawah. Jumlah dan nama
 * tahapnya mengikuti `steps`; garis penghubung digambar oleh setiap tahap kecuali yang terakhir.
 */
export function JourneyTimeline({ steps }: { steps: readonly LandingStep[] }) {
  return (
    <ol aria-label="Alur layanan" className="flex max-desktop:flex-col">
      {steps.map((step, index) => {
        const color = shade(index, steps.length);
        const isLast = index === steps.length - 1;
        return (
          <li
            key={step.title}
            style={{ color }}
            className="relative flex flex-1 gap-4 desktop:flex-col desktop:items-center desktop:px-2 desktop:text-center max-desktop:not-last:pb-8"
          >
            {!isLast && (
              <span
                aria-hidden="true"
                className="absolute bg-line max-desktop:top-12 max-desktop:bottom-0 max-desktop:left-[23px] max-desktop:w-0.5 desktop:top-[23px] desktop:left-[calc(50%+24px)] desktop:h-0.5 desktop:w-[calc(100%-48px)]"
              >
                <span className="absolute inset-0 bg-current max-desktop:bottom-1/2 desktop:right-1/2" />
                <span className="absolute top-1/2 left-1/2 grid size-5 -translate-1/2 place-items-center rounded-full border-2 border-current bg-surface">
                  <span className="size-2.5 rounded-full bg-current" />
                </span>
              </span>
            )}
            <span
              aria-hidden="true"
              className="relative grid size-12 shrink-0 place-items-center rounded-full bg-current shadow-float"
            >
              <span className="font-display text-base font-bold text-on-brand">
                {String(index + 1).padStart(2, "0")}
              </span>
            </span>
            <span className="max-desktop:self-center desktop:mt-3">
              <b className="block font-display text-[17px] leading-snug font-bold text-ink">
                {step.title}
              </b>
              {step.detail && (
                <span className="mt-1 block max-w-48 text-sm text-ink-soft max-desktop:max-w-none">
                  {step.detail}
                </span>
              )}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
