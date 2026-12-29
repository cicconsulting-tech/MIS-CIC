import { Building2, type LucideIcon, MapPinned, UsersRound } from "lucide-react";
import type { LandingFigure, LandingFigureKey } from "../../landing.types";
import { IconTile } from "../IconTile";

type Look = { place: string; icon: LucideIcon; tone: "soft" | "accent" | "brand" };

/** Letak dan ikon tetap menurut arti angkanya, jadi angka yang kosong tidak menggeser yang lain. */
const looks: Partial<Record<LandingFigureKey, Look>> = {
  businesses: { place: "top-0 left-0", icon: Building2, tone: "soft" },
  consultants: {
    place: "right-0 bottom-[36%] min-[1100px]:bottom-[17%] min-[1240px]:-right-6",
    icon: UsersRound,
    tone: "brand",
  },
  provinces: { place: "bottom-0 left-[4%]", icon: MapPinned, tone: "accent" },
};

/** Kartu angka yang melayang di lingkaran hero. */
export function StatCard({ figure }: { figure: LandingFigure }) {
  const look = looks[figure.key];
  if (!look) return null;
  return (
    <li
      className={`absolute flex items-start gap-3 rounded-panel border border-line bg-surface/95 px-3.5 py-3 shadow-float min-[1100px]:gap-5 min-[1100px]:px-5 min-[1100px]:py-4 ${look.place}`}
    >
      <span className="max-w-24">
        <b className="block font-display text-[26px] leading-none font-extrabold text-ink min-[1100px]:text-[34px]">
          {figure.value}
        </b>
        <span className="mt-1.5 block text-small text-ink/80 min-[1100px]:text-sm">
          {figure.label}
        </span>
      </span>
      <IconTile icon={look.icon} tone={look.tone} />
    </li>
  );
}
