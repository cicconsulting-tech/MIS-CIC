import { ArrowRight, Check, Sparkle } from "lucide-react";
import { ButtonLink } from "@/components/atoms/Button";
import type { LandingService, ServiceAccent } from "../../landing.types";
import { cardClass } from "../../styles";
import { IconTile } from "../IconTile";

const accents: Record<ServiceAccent, { bar: string; wash: string; text: string }> = {
  brand: { bar: "bg-brand-strong", wash: "from-brand-soft", text: "text-brand-strong" },
  accent: { bar: "bg-accent", wash: "from-accent-soft", text: "text-accent-ink" },
  ink: { bar: "bg-brand", wash: "from-canvas", text: "text-brand" },
};

/** Satu layanan: pita warna, ikon, butir isi, dan tombol bila ada tujuannya. */
export function ServiceCard({ title, points, icon, accent, badge, action }: LandingService) {
  const look = accents[accent];
  return (
    <li
      className={`relative flex flex-col overflow-hidden min-[661px]:max-wide:last:odd:col-span-2 p-6 pt-8 transition-[translate,box-shadow] duration-200 hover:shadow-float motion-safe:hover:-translate-y-1 ${cardClass}`}
    >
      <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-2 ${look.bar}`} />
      <span
        aria-hidden="true"
        className={`absolute inset-x-0 top-2 h-1/2 bg-linear-to-b to-surface opacity-70 ${look.wash}`}
      />
      <span className="relative flex items-start justify-between gap-3">
        <IconTile icon={icon} tone={accent} size="lg" />
        {badge && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-small font-medium text-accent-ink">
            <Sparkle aria-hidden="true" className="size-3.5 fill-current" />
            {badge}
          </span>
        )}
      </span>
      <h3 className="relative mt-5 text-xl leading-snug font-bold">{title}</h3>
      <ul className="relative mt-3 mb-6 space-y-2.5">
        {points.map((point) => (
          <li key={point} className="flex items-start gap-2.5">
            <Check aria-hidden="true" className={`mt-0.5 size-4.5 shrink-0 ${look.text}`} />
            {point}
          </li>
        ))}
      </ul>
      {action && (
        <ButtonLink
          href={action.href}
          variant="secondary"
          size="base"
          aria-label={`${action.label}: ${title}`}
          className="relative mt-auto self-start"
        >
          {action.label}
          <ArrowRight aria-hidden="true" className={`size-4 ${look.text}`} />
        </ButtonLink>
      )}
    </li>
  );
}
