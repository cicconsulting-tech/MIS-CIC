import type { AssignedProjectDetail } from "@cic/contracts";
import { StatusBadge } from "@/components/atoms/Badge";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { DescriptionItem, DescriptionList } from "@/components/molecules/DescriptionList";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { Dialog } from "@/components/organisms/Dialog";
import { formatDay } from "@/lib/calendar-day";
import { isAccessError } from "@/session/private-data";
import { useProject } from "../../api";
import { statusLabels, typeLabels } from "../../labels";
import { MemberLine } from "../MemberLine";
import { DelegatedClientSection } from "./DelegatedClientSection";

/** Pasang dengan `key` dari `useAuthorizationKey` dan ID, supaya data yang terbuka ikut dibuang. */
export function MyProjectDetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const project = useProject(id);
  const shown = project.isSuccess && project.data.scope === "assigned" ? project.data : null;
  return (
    <Dialog title="Rincian proyek saya" placement="side" onClose={onClose}>
      <div className="pr-12">
        {project.isPending && <LoadingSkeleton label="Memuat rincian proyek…" rows={6} />}
      </div>
      {isAccessError(project.error) ? (
        <div className="mt-12">
          <EmptyState
            title="Proyek ini tidak tersedia untuk Anda"
            description="Alamatnya mungkin salah, atau Anda sudah tidak menjadi anggotanya."
          />
        </div>
      ) : (
        project.isError && (
          <div className="pr-12">
            <ErrorNotice error={project.error} onRetry={() => project.refetch()} />
          </div>
        )
      )}
      {shown && <Details project={shown} />}
    </Dialog>
  );
}

function Details({ project }: { project: AssignedProjectDetail }) {
  const { status } = project;
  return (
    <>
      <div className="mb-4.5 pr-12">
        <h3 className="text-lg font-bold break-words">{project.code}</h3>
        <p className="mt-2 flex flex-wrap gap-1">
          <StatusBadge tone={statusLabels[status].tone}>{statusLabels[status].label}</StatusBadge>
          <StatusBadge tone="neutral">{typeLabels[project.type]}</StatusBadge>
        </p>
      </div>
      <DescriptionList>
        <DescriptionItem label="Ketua">{project.leadName}</DescriptionItem>
        <DescriptionItem label="Tanggal mulai">
          {project.startsOn && formatDay(project.startsOn)}
        </DescriptionItem>
        <DescriptionItem label="Target selesai">
          {project.targetEndsOn && formatDay(project.targetEndsOn)}
        </DescriptionItem>
      </DescriptionList>
      <DelegatedClientSection projectId={project.id} />
      <section aria-label="Anggota proyek" className="mt-6">
        <h4 className="mb-2.5 font-display font-bold text-brand">Anggota</h4>
        <ul className="divide-y divide-line">
          {project.members.map((member) => (
            <li key={`${member.name} ${member.role} ${member.joinedOn}`} className="py-2.5">
              <MemberLine {...member} />
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
