import type { AssignedProjectListItem, Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Link, type To } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { formatDay } from "@/lib/calendar-day";
import { statusLabels, typeLabels } from "../../labels";

type Props = {
  query: UseQueryResult<Page<AssignedProjectListItem>>;
  emptyMessage: string;
  detailOf: (id: string) => To;
  onOpen: (id: string) => void;
  onPageChange: (page: string) => void;
  onPageSizeChange: (pageSize: string) => void;
};

/** Proyek yang diikuti. Kodenya menjadi link; nama proyek dan kliennya tidak dikirim (Q-57). */
export function MyProjectTable({ detailOf, onOpen, ...table }: Props) {
  const columns: Column<AssignedProjectListItem>[] = [
    {
      header: "Kode",
      cell: (row) => (
        <Link to={detailOf(row.id)} className="font-semibold hover:text-brand-strong">
          {row.code}
        </Link>
      ),
    },
    { header: "Jenis", cell: (row) => typeLabels[row.type] },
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
      cell: (row) => (row.targetEndsOn ? formatDay(row.targetEndsOn) : "–"),
    },
  ];
  return (
    <DataTable
      caption="Daftar proyek saya"
      columns={columns}
      onRowClick={(row) => onOpen(row.id)}
      {...table}
    />
  );
}
