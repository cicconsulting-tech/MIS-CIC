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
          className="mt-10 grid gap-3 min-[661px]:grid-cols-2 min-[661px]:auto-rows-fr min-[661px]:gap-5 wide:grid-cols-4"
        >
          {items.map((service) => (
            <ServiceCard key={service.title} {...service} />
          ))}
        </ul>
      </div>
    </section>
  );
}
