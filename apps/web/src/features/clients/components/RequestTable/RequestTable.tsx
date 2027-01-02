import type { ConsultationRequestSummary, Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { requestStatuses } from "@/lib/request-status";
import { statusLabels } from "../../labels";

type Props = {
  query: UseQueryResult<Page<ConsultationRequestSummary>>;
  emptyMessage: string;
  onPageChange: (page: string) => void;
  onPageSizeChange: (pageSize: string) => void;
};

const time = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Jakarta",
});

const columns: Column<ConsultationRequestSummary>[] = [
  {
    header: "Usaha",
    cell: ({ client }) => (
      <>
        <Link
          to={`/app/klien/${client.id}`}
          className="block font-semibold hover:text-brand-strong [overflow-wrap:anywhere]"
        >
          {client.businessName}
        </Link>
        <span className="block text-small text-ink-soft">{client.code}</span>
      </>
    ),
  },
  { header: "Layanan", cell: ({ programName }) => programName },
  {
    header: "Diajukan",
    cell: ({ createdAt }) => (
      <span className="desktop:whitespace-nowrap">{time.format(new Date(createdAt))} WIB</span>
    ),
  },
  {
    header: "Status pengajuan",
    cell: ({ status }) => (
      <StatusBadge tone={requestStatuses[status].tone}>{requestStatuses[status].label}</StatusBadge>
    ),
  },
  {
    header: "Tahap klien",
    cell: ({ client }) => (
      <>
        {client.stageLabel}
        <span className="mt-0.5 flex flex-wrap gap-1 whitespace-nowrap max-desktop:justify-end">
          <StatusBadge tone={statusLabels[client.status].tone}>
            {statusLabels[client.status].label}
          </StatusBadge>
          {client.isArchived && <StatusBadge tone="attention">Terarsip</StatusBadge>}
        </span>
      </>
    ),
  },
];

/** Pengajuan dari portal. Isi jawabannya tidak dikirim server, jadi tidak ada di sini. */
export const RequestTable = (props: Props) => (
  <DataTable caption="Daftar pengajuan" columns={columns} {...props} />
);
