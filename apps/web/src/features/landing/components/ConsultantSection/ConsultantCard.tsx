import { Avatar } from "@/components/atoms/Avatar";
import type { ConsultantProfile } from "../../landing.types";
import { cardClass } from "../../styles";
import { Chip } from "../Chip";

export function ConsultantCard({ person }: { person: ConsultantProfile }) {
  return (
    <li className={`${cardClass} min-w-0 p-3.5`}>
      <div className="flex items-center gap-3">
        <span className="shrink-0">
          <Avatar name={person.name} decorative />
        </span>
        <div className="min-w-0">
          <b className="block text-sm font-semibold text-ink">{person.name}</b>
          <p className="text-small text-ink-soft">{person.place}</p>
        </div>
      </div>
      <div className="mt-2.5 flex flex-wrap gap-1">
        {person.expertise.map((item, index) => (
          <Chip key={item} tone={index === 0 ? "brand" : "accent"}>
            {item}
          </Chip>
        ))}
      </div>
    </li>
  );
}
