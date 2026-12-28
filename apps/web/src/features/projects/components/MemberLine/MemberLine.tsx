import type { AssignedProjectDetail } from "@cic/contracts";
import { formatDay } from "@/lib/calendar-day";
import { originLabels, roleLabels } from "../../labels";

type Props = Pick<
  AssignedProjectDetail["members"][number],
  "name" | "role" | "origin" | "joinedOn"
>;

/** Nama dan keterangan satu anggota proyek. */
export function MemberLine({ name, role, origin, joinedOn }: Props) {
  return (
    <>
      <span className="block font-medium break-words">{name}</span>
      <span className="block text-small text-ink-soft">
        {`${roleLabels[role]} · ${originLabels[origin]} · sejak ${formatDay(joinedOn)}`}
      </span>
    </>
  );
}
