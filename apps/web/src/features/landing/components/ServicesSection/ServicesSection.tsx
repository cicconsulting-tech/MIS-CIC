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
          className="mt-10 grid gap-6 min-[661px]:grid-cols-2 wide:grid-cols-3"
        >
          {items.map((service) => (
            <ServiceCard key={service.title} {...service} />
          ))}
        </ul>
      </div>
    </section>
  );
}
