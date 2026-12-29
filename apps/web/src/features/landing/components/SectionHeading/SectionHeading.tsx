import { Sparkle } from "lucide-react";
import type { LandingHeading } from "../../landing.types";

const tones = {
  light: {
    eyebrow: "bg-accent-soft text-accent-ink",
    title: "text-ink",
    lead: "text-ink-soft",
  },
  dark: { eyebrow: "text-chart-5", title: "text-on-brand", lead: "text-on-brand/80" },
} as const;

/** Kepala bagian landing: label kecil (ditulis kapital di isinya, supaya "CORe" tetap benar), judul `h2`, dan pengantar. `id` dipakai `aria-labelledby`. */
export function SectionHeading({
  id,
  eyebrow,
  title,
  lead,
  tone = "light",
}: LandingHeading & { id: string; tone?: keyof typeof tones }) {
  const look = tones[tone];
  return (
    <div className="mx-auto max-w-190 text-center">
      <p
        className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-small font-semibold tracking-[0.04em] ${look.eyebrow}`}
      >
        <Sparkle aria-hidden="true" className="size-3.5 fill-current" />
        {eyebrow}
      </p>
      <h2 id={id} className={`heading-section mt-3 leading-tight text-balance ${look.title}`}>
        {title}
      </h2>
      {lead && (
        <p className={`mx-auto mt-3 max-w-160 text-lg leading-relaxed text-pretty ${look.lead}`}>
          {lead}
        </p>
      )}
    </div>
  );
}
