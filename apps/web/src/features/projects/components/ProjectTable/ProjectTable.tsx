import type { CentralProjectListItem, Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link, type To } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { formatDay } from "@/lib/calendar-day";
import { statusLabels, typeLabels } from "../../labels";

type Props = {
  query: UseQueryResult<Page<CentralProjectListItem>>;
  emptyMessage: string;
  detailOf: (id: string) => To;
  onOpen: (id: string) => void;
  onPageChange: (page: string) => void;
  onPageSizeChange: (pageSize: string) => void;
};

/** Daftar proyek. Nama proyek adalah link ke rinciannya. */
export function ProjectTable({ detailOf, onOpen, ...table }: Props) {
  const columns: Column<CentralProjectListItem>[] = [
    {
      header: "Proyek",
      cell: (row) => (
        <>
          <Link to={detailOf(row.id)} className="block font-semibold hover:text-brand-strong">
            {row.central.name}
          </Link>
          <span className="block text-small text-ink-soft">{row.code}</span>
        </>
      ),
    },
    {
      header: "Klien",
      cell: ({ central: { client } }) => (
        <>
          {client.businessName}
          {client.isClosed && (
            <span className="mt-0.5 block">
              <StatusBadge tone="attention">Klien berhenti</StatusBadge>
            </span>
          )}
        </>
      ),
    },
    {
      header: "Jenis",
      cell: (row) => <span className="whitespace-nowrap">{typeLabels[row.type]}</span>,
    },
    { header: "Ketua", cell: (row) => row.leadName },
    {
      header: "Status",
      cell: (row) => (
        <StatusBadge tone={statusLabels[row.status].tone}>
          {statusLabels[row.status].label}
        </StatusBadge>
      ),
    },
    {
      header: "Target selesai",
      cell: (row) => (
        <span className="whitespace-nowrap">
          {row.targetEndsOn ? formatDay(row.targetEndsOn) : "–"}
        </span>
      ),
    },
  ];
  return (
    <DataTable
      caption="Daftar proyek"
      columns={columns}
      onRowClick={(row) => onOpen(row.id)}
      {...table}
    />
  );
}
