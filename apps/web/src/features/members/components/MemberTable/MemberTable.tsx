import type { FullMember, Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { formatDay } from "@/lib/calendar-day";
import type { MemberRow } from "../../api";

type Props = {
  query: UseQueryResult<Page<MemberRow>>;
  emptyMessage: string;
  seesAll: boolean;
  /** Null bila pengguna tidak boleh mengelola member. */
  onChangeStatus: ((member: FullMember) => void) | null;
  onPageChange: (page: string) => void;
  onPageSizeChange: (pageSize: string) => void;
};

/**
 * Bagi yang aksesnya terbatas, kolom kosong hanya “—”: tanpa keterangan yang menyebut kelengkapan
 * profil atau kapan orangnya mendaftar.
 */
export function MemberTable({ seesAll, onChangeStatus, ...table }: Props) {
  const orEmpty = (value: string | null) =>
    value ?? (seesAll ? <span className="text-ink-soft">Belum diisi</span> : "—");
  const status: Column<MemberRow> = {
    header: "Status",
    cell: (row) => <StatusBadge active={row.status === "active"} />,
  };

  const limited: Column<MemberRow>[] = [
    { header: "Nama", cell: ({ name }) => <span className="font-semibold">{name}</span> },
    { header: "WA", cell: ({ phoneE164 }) => orEmpty(phoneE164) },
    { header: "Usaha", cell: ({ businessName }) => orEmpty(businessName) },
    { header: "Jenis bisnis", cell: ({ sector }) => orEmpty(sector) },
    { header: "Kota", cell: ({ city }) => orEmpty(city) },
    { header: "Provinsi", cell: ({ province }) => orEmpty(province) },
    status,
  ];
  const only = (header: string, cell: (member: FullMember) => ReactNode): Column<MemberRow> => ({
    header,
    cell: (row) => (row.view === "full" ? cell(row) : null),
  });
  const full: Column<MemberRow>[] = [
    only("Nama", ({ name, email }) => (
      <>
        <span className="block font-semibold desktop:min-w-40">{name}</span>
        <span className="block text-small text-ink-soft [overflow-wrap:anywhere]">{email}</span>
      </>
    )),
    { header: "WA", cell: ({ phoneE164 }) => orEmpty(phoneE164) },
    only("Usaha", ({ businessName, businessAddress }) => (
      <>
        <span className="block">{orEmpty(businessName)}</span>
        {businessAddress && (
          <span className="block text-small text-ink-soft">{businessAddress}</span>
        )}
      </>
    )),
    { header: "Jenis bisnis", cell: ({ sector }) => orEmpty(sector) },
    only("Domisili", ({ districtName, city, province }) => (
      <span className="block desktop:min-w-40">
        {orEmpty([city, province].filter(Boolean).join(", ") || null)}
        {districtName && <span className="block text-small text-ink-soft">{districtName}</span>}
      </span>
    )),
    only("Tanggal daftar", ({ registeredOn }) => (
      <span className="whitespace-nowrap">{formatDay(registeredOn)}</span>
    )),
    status,
  ];
  if (onChangeStatus)
    full.push(
      only("Tindakan", (member) => {
        const label = member.status === "active" ? "Nonaktifkan" : "Aktifkan";
        return (
          <Button
            variant="secondary"
            size="sm"
            aria-label={`${label} ${member.name}`}
            onClick={() => onChangeStatus(member)}
          >
            {label}
          </Button>
        );
      }),
    );
  return <DataTable caption="Daftar member" columns={seesAll ? full : limited} {...table} />;
}
