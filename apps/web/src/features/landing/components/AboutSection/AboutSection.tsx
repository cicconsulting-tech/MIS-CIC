import { CircleCheck } from "lucide-react";
import type { LandingContent } from "../../landing.types";
import { sectionClass } from "../../styles";
import { SectionHeading } from "../SectionHeading";
import { JourneyTimeline } from "./JourneyTimeline";

/** Tentang CORe ISEC, keunggulan (bila sudah disetujui), dan alur layanan. */
export function AboutSection({ about, journey }: Pick<LandingContent, "about" | "journey">) {
  const { highlights, ...heading } = about;
  return (
    <section
      id="profil"
      aria-labelledby="profil-title"
      className={`${sectionClass} bg-[linear-gradient(160deg,var(--color-surface),color-mix(in_srgb,var(--color-accent-soft)_55%,var(--color-surface)))]`}
    >
      <div className="container-landing">
        <SectionHeading id="profil-title" {...heading} />
        {highlights && (
          <ul aria-label="Keunggulan" className="mt-7 flex flex-wrap justify-center gap-3">
            {highlights.map((highlight) => (
              <li
                key={highlight}
                className="flex items-center gap-2 rounded-control border border-line bg-surface px-3.5 py-2 text-sm font-medium"
              >
                <CircleCheck
                  aria-hidden="true"
                  className="size-5 fill-success text-surface"
                  strokeWidth={2.25}
                />
                {highlight}
              </li>
            ))}
          </ul>
        )}
        <div id="alur" className="scroll-mt-28 pt-14">
          <JourneyTimeline steps={journey.steps} />
          {journey.note && <p className="mt-9 text-center text-sm text-ink-soft">{journey.note}</p>}
        </div>
      </div>
    </section>
  );
}
