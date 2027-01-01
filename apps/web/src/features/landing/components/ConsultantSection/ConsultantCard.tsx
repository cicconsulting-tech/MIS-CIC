import { Avatar } from "@/components/atoms/Avatar";
import type { ConsultantProfile } from "../../landing.types";
import { cardClass } from "../../styles";
import { Chip } from "../Chip";

function Labels({
  title,
  items,
  tone,
}: {
  title: string;
  items: readonly string[];
  tone: "brand" | "accent";
}) {
  if (items.length === 0) return null;
  return (
    <div className="mt-2.5">
      <dt className="text-xs text-ink-soft">{title}</dt>
      <dd className="mt-1 flex flex-wrap gap-1">
        {items.map((item) => (
          <Chip key={item} tone={tone}>
            {item}
          </Chip>
        ))}
      </dd>
    </div>
  );
}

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
      <dl>
        <Labels title="Spesialisasi" items={person.expertise} tone="brand" />
        <Labels title="Bidang Industri" items={person.industries ?? []} tone="accent" />
      </dl>
    </li>
  );
}
