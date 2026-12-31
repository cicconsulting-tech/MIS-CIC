import type { RequestSection } from "@cic/contracts";
import { Check } from "lucide-react";

export const consultationSteps: readonly { title: string; sections: readonly RequestSection[] }[] =
  [
    { title: "Data Diri & Kepemilikan", sections: ["applicant"] },
    { title: "Profil Bisnis", sections: ["business"] },
    { title: "Operasional & SDM", sections: ["operations"] },
    { title: "Keuangan & Akad", sections: ["finance", "sharia"] },
    { title: "Jadwal & Konfirmasi", sections: ["goals", "preferences", "referral", "consent"] },
  ];

export function ConsultationStepper({ step }: { step: number }) {
  return (
    <ol
      aria-label="Tahap formulir"
      className="mt-5 grid grid-cols-5 border-t border-line pt-4 max-sm:sr-only"
    >
      {consultationSteps.map(({ title }, index) => {
        const number = index + 1;
        const active = number === step;
        const passed = number < step;
        const connector =
          index > 0 ? (number <= step ? "before:bg-brand" : "before:bg-line") : "before:hidden";
        return (
          <li
            key={title}
            aria-current={active ? "step" : undefined}
            className={
              "relative flex min-w-0 flex-col items-center gap-2 px-1 text-center before:absolute before:top-4 before:right-1/2 before:h-0.5 before:w-full sm:before:top-5 " +
              connector
            }
          >
            <span
              aria-hidden="true"
              className={
                "relative z-10 grid size-8 place-items-center rounded-full border-2 text-sm font-semibold sm:size-10 " +
                (active || passed
                  ? "border-brand bg-brand text-on-brand"
                  : "border-line-strong bg-canvas text-ink-soft") +
                (active ? " ring-4 ring-brand-soft" : "")
              }
            >
              {passed ? <Check className="size-4 sm:size-5" /> : number}
            </span>
            <span
              className={
                active
                  ? "sr-only font-semibold text-ink sm:not-sr-only sm:text-sm"
                  : "sr-only text-ink-soft sm:not-sr-only sm:text-sm"
              }
            >
              {title}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
