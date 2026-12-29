import type { LandingContent } from "../../landing.types";
import { sectionClass } from "../../styles";
import { SectionHeading } from "../SectionHeading";
import { ServiceCard } from "./ServiceCard";

export function ServicesSection({ items, ...heading }: LandingContent["services"]) {
  return (
    <section id="layanan" aria-labelledby="layanan-title" className={sectionClass}>
      <div className="container-landing">
        <SectionHeading id="layanan-title" {...heading} />
        <ul
          aria-label="Layanan"
          className="mt-10 grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-6"
        >
          {items.map((service) => (
            <ServiceCard key={service.title} {...service} />
          ))}
        </ul>
      </div>
    </section>
  );
}
