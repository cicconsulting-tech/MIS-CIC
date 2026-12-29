import { CalendarDays, ClipboardCheck, MapPin, Users } from "lucide-react";
import type { LandingFigure, LandingQuote } from "../../landing.types";
import { cardClass, nightClass, sectionClass } from "../../styles";
import { IconTile } from "../IconTile";
import { SectionHeading } from "../SectionHeading";

const icons = {
  businesses: ClipboardCheck,
  projects: CalendarDays,
  consultants: Users,
  provinces: MapPin,
};

const numberFormat = new Intl.NumberFormat("id-ID");

function ImpactCard({ figure }: { figure: LandingFigure }) {
  return (
    <li className={`${cardClass} p-4 text-ink sm:p-5`}>
      <IconTile icon={icons[figure.key]} />
      <b className="mt-3 block font-display text-[clamp(1.75rem,3vw,2.5rem)] leading-none font-extrabold text-brand tabular-nums">
        {numberFormat.format(figure.value)}
      </b>
      <span className="mt-1 block text-sm font-medium sm:text-base">{figure.label}</span>
    </li>
  );
}

export function ImpactSection({
  figures,
  note,
  quote,
}: {
  figures: readonly LandingFigure[];
  note?: string | undefined;
  quote?: LandingQuote | undefined;
}) {
  return (
    <section id="dampak" aria-labelledby="dampak-title" className={`${sectionClass} ${nightClass}`}>
      <div className="container-landing">
        <SectionHeading
          id="dampak-title"
          eyebrow="DAMPAK NYATA"
          title="Dampak Nyata Pendampingan"
          lead="Statistik dan jangkauan pendampingan CORe ISEC."
          tone="dark"
        />
        <ul className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          {figures.map((figure) => (
            <ImpactCard key={figure.key} figure={figure} />
          ))}
        </ul>
        {quote && (
          <figure className="mx-auto mt-7 w-fit rounded-control border border-on-brand/20 bg-on-brand/10 px-4 py-2.5 text-center text-sm">
            <blockquote className="inline">“{quote.text}”</blockquote>{" "}
            <figcaption className="inline font-semibold">— {quote.source}</figcaption>
          </figure>
        )}
        {note && <p className="mt-4 text-center text-small text-on-brand/80">{note}</p>}
      </div>
    </section>
  );
}
