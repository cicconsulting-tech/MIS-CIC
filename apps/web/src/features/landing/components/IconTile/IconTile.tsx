import type { LucideIcon } from "lucide-react";

const tones = {
  soft: "bg-brand-soft text-brand",
  brand: "bg-[linear-gradient(145deg,var(--color-brand-bright),var(--color-brand))] text-on-brand",
  accent: "bg-[linear-gradient(145deg,var(--color-chart-5),var(--color-accent))] text-on-brand",
  ink: "bg-[linear-gradient(145deg,var(--color-brand),var(--color-ink))] text-chart-7",
} as const;

const sizes = {
  sm: { box: "size-9 rounded-lg", icon: "size-4.5" },
  md: { box: "size-10 rounded-control", icon: "size-5" },
  lg: { box: "size-14 rounded-card shadow-hover", icon: "size-7" },
} as const;

/** Ikon hiasan di kotak berwarna. Maknanya selalu tertulis di sebelahnya, jadi tidak dibacakan. */
export function IconTile({
  icon: Icon,
  tone = "soft",
  size = "md",
}: {
  icon: LucideIcon;
  tone?: keyof typeof tones;
  size?: keyof typeof sizes;
}) {
  return (
    <span
      aria-hidden="true"
      className={`grid shrink-0 place-items-center ${tones[tone]} ${sizes[size].box}`}
    >
      <Icon className={sizes[size].icon} strokeWidth={1.75} />
    </span>
  );
}
