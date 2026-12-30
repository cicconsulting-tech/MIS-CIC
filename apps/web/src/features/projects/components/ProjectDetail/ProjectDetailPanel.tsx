import type { CentralProjectDetail, ProjectStatus } from "@cic/contracts";
import { useState } from "react";
import { Link } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { DescriptionItem, DescriptionList } from "@/components/molecules/DescriptionList";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { Dialog } from "@/components/organisms/Dialog";
import { formatDay } from "@/lib/calendar-day";
import { useCan } from "@/session/session";
import { useProject } from "../../api";
import { groupLabels, statusLabels, typeLabels } from "../../labels";
import { MemberLine } from "../MemberLine";
import {
  AddMemberDialog,
  ChangeLeadDialog,
  type Delegate,
  DelegationDialog,
  EditDialog,
  RemoveMemberDialog,
  StatusDialog,
} from "./ProjectDialogs";

type Action =
  | { kind: "edit" | "add" | "lead" }
  | { kind: "status"; to: ProjectStatus }
  | { kind: "remove"; member: { memberId: string; name: string } }
  | { kind: "access"; member: Delegate };
/** Proyek dan versinya saat tindakan dibuka. */
type Open = { action: Action; project: CentralProjectDetail; version: number };

/** Pasang dengan `key` dari `useAuthorizationKey` dan ID, supaya dialognya ikut dibuang. */
export function ProjectDetailPanel({ id, onClose }: { id: string; onClose: () => void }) {
  const project = useProject(id);
  const [open, setOpen] = useState<Open | null>(null);
  const shown = project.isSuccess && project.data.scope === "all" ? project.data : null;
  const close = () => setOpen(null);
  return (
    <Dialog title="Rincian proyek" placement="side" onClose={onClose}>
      <div className="pr-12">
        {project.isPending && <LoadingSkeleton label="Memuat rincian proyek…" rows={8} />}
        {project.isError && <ErrorNotice error={project.error} onRetry={() => project.refetch()} />}
      </div>
      {shown && (
        <Details
          project={shown}
          onAction={(action) =>
            shown.manage && setOpen({ action, project: shown, version: shown.manage.version })
          }
        />
      )}
      {shown && open && <ActionFor {...open} onClose={close} />}
    </Dialog>
  );
}

function ActionFor({ action, ...props }: Open & { onClose: () => void }) {
  switch (action.kind) {
    case "edit":
      return <EditDialog {...props} />;
    case "add":
      return <AddMemberDialog {...props} />;
    case "lead":
      return <ChangeLeadDialog {...props} />;
    case "access":
      return <DelegationDialog {...props} member={action.member} />;
    case "status":
      return <StatusDialog {...props} to={action.to} />;
    case "remove":
      return <RemoveMemberDialog {...props} member={action.member} />;
  }
}

function Details({
  project,
  onAction,
}: {
  project: CentralProjectDetail;
  onAction: (action: Action) => void;
}) {
  const can = useCan();
  const { central, manage, members, status } = project;
  const next = manage?.nextStatuses ?? [];
  const canChange = next.length > 0;
  return (
    <>
      <div className="mb-4.5 pr-12">
        <h3 className="text-lg font-bold break-words">{central.name}</h3>
        <p className="text-small text-ink-soft">{project.code}</p>
        <p className="mt-2 flex flex-wrap gap-1">
          <StatusBadge tone={statusLabels[status].tone}>{statusLabels[status].label}</StatusBadge>
          <StatusBadge tone="neutral">{typeLabels[project.type]}</StatusBadge>
        </p>
      </div>
      {central.client.isClosed && canChange && (
        <p role="note" className="mb-4 rounded-control bg-accent-soft px-3 py-2 text-accent-ink">
          Klien ini tidak lanjut atau terarsip. Tutup proyeknya bila memang sudah berhenti.
        </p>
      )}
      <DescriptionList>
        <DescriptionItem label="Klien">
          {can("clients.read", "all") ? (
            <Link to={`/app/klien/${central.client.id}`} className="underline">
              {central.client.businessName}
            </Link>
          ) : (
            central.client.businessName
          )}
        </DescriptionItem>
        <DescriptionItem label="Tanggal mulai">
          {project.startsOn && formatDay(project.startsOn)}
        </DescriptionItem>
        <DescriptionItem label="Target selesai">
          {project.targetEndsOn && formatDay(project.targetEndsOn)}
        </DescriptionItem>
        {central.statusReason && (
          <DescriptionItem label="Alasan status">
            <span className="whitespace-pre-line">{central.statusReason}</span>
          </DescriptionItem>
        )}
      </DescriptionList>
      {canChange && (
        <section aria-label="Kelola proyek" className="mt-5 flex flex-wrap gap-2.5">
          <Button onClick={() => onAction({ kind: "edit" })}>Ubah</Button>
          {next.map((to) => (
            <Button key={to} variant="secondary" onClick={() => onAction({ kind: "status", to })}>
              {to === "running" && status === "on_hold"
                ? "Lanjutkan"
                : {
                    running: "Mulai",
                    on_hold: "Tunda",
                    completed: "Selesaikan",
                    cancelled: "Batalkan",
                    preparation: "",
                  }[to]}
            </Button>
          ))}
        </section>
      )}
      <section aria-label="Anggota proyek" className="mt-6">
        <h4 className="mb-2.5 font-display font-bold text-brand">Anggota</h4>
        <ul className="divide-y divide-line">
          {members.map(({ memberId, name, role, origin, joinedOn, delegation }) => (
            <li
              key={memberId ?? `${name} ${role}`}
              className="flex flex-wrap items-center justify-between gap-2 py-2.5"
            >
              <span className="min-w-0">
                <MemberLine name={name} role={role} origin={origin} joinedOn={joinedOn} />
                {delegation !== undefined && (
                  <span className="block text-small text-ink-soft">
                    {`Akses data klien: ${delegation ? delegation.groups.map((group) => groupLabels[group]).join(", ") : "tidak ada"}`}
                  </span>
                )}
              </span>
              <span className="flex flex-wrap gap-2">
                {canChange && memberId && delegation !== undefined && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Atur akses data ${name}`}
                    onClick={() =>
                      onAction({
                        kind: "access",
                        member: { memberId, name, groups: delegation?.groups ?? [] },
                      })
                    }
                  >
                    Atur akses
                  </Button>
                )}
                {canChange && memberId && role !== "lead" && (
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`Keluarkan ${name}`}
                    onClick={() => onAction({ kind: "remove", member: { memberId, name } })}
                  >
                    Keluarkan
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
        {canChange && (
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Button variant="secondary" onClick={() => onAction({ kind: "add" })}>
              Tambah anggota
            </Button>
            <Button variant="secondary" onClick={() => onAction({ kind: "lead" })}>
              Ganti ketua
            </Button>
          </div>
        )}
      </section>
    </>
  );
}
