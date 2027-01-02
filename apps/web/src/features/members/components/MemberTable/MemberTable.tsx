import type { FullMember, Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { Link } from "react-router";
import { StatusBadge } from "@/components/atoms/Badge";
import { Button } from "@/components/atoms/Button";
import { type Column, DataTable } from "@/components/organisms/DataTable";
import { formatDay } from "@/lib/calendar-day";
import type { MemberRow } from "../../api";

type Props = {
  query: UseQueryResult<Page<MemberRow>>;
  emptyMessage: string;
  seesAll: boolean;
  /** Kolom klien hanya untuk yang boleh melihatnya; server juga tidak mengirimnya. */
  seesClients: boolean;
  /** Null bila pengguna tidak boleh mengelola member. */
  onChangeStatus: ((member: FullMember) => void) | null;
  onPageChange: (page: string) => void;
  onPageSizeChange: (pageSize: string) => void;
};

/** Yang belum punya akun dikenal lewat pemiliknya, atau usahanya bila pemiliknya tidak boleh dilihat. */
const nameOf = ({ member, client }: MemberRow) =>
  member?.name ?? client?.ownerName ?? client?.businessName;
const phoneOf = ({ member, client }: MemberRow) =>
  (member ? member.phoneE164 : client?.ownerPhoneE164) ?? null;
/** Isian member didahulukan; yang kosong dilengkapi dari data kliennya. */
const detailOf = ({ member, client }: MemberRow, field: "businessName" | "sector") =>
  member?.[field] ?? client?.[field] ?? null;
/** Kota dan provinsi selalu dari sumber yang sama. */
const placeOf = ({ member, client }: MemberRow) => (member?.city ? member : (client ?? member));

const clientColumn: Column<MemberRow> = {
  header: "Klien",
  cell: ({ client }) =>
    client ? (
      <>
        <Link
          to={`/app/klien/${client.id}`}
          className="inline-flex min-h-11 items-center whitespace-nowrap font-medium text-brand underline desktop:min-h-0"
        >
          {client.code}
        </Link>
        <span className="block">{client.stage.label}</span>
        {client.archivedAt && <StatusBadge tone="attention">Terarsip</StatusBadge>}
      </>
    ) : (
      "—"
    ),
};

/**
 * Bagi yang aksesnya terbatas, kolom kosong hanya “—”: tanpa keterangan yang menyebut kelengkapan
 * profil atau kapan orangnya mendaftar.
 */
export function MemberTable({ seesAll, seesClients, onChangeStatus, ...table }: Props) {
  const orEmpty = (value: string | null) =>
    value ?? (seesAll ? <span className="text-ink-soft">Belum diisi</span> : "—");
  const samePhone = ({ hasSamePhone }: MemberRow) =>
    hasSamePhone && (
      <span className="whitespace-nowrap">
        <StatusBadge tone="attention">Nomor WA sama dengan data lain</StatusBadge>
      </span>
    );
  const status: Column<MemberRow>[] = [
    {
      header: "Status",
      cell: ({ member }) =>
        member ? (
          <StatusBadge active={member.status === "active"} />
        ) : (
          <span className="whitespace-nowrap">
            <StatusBadge tone="info">Belum punya akun</StatusBadge>
          </span>
        ),
    },
  ];

  // Tepat sesudah nama, supaya tetap terlihat saat tabelnya lebih lebar dari layar.
  const identification = seesClients ? [clientColumn, ...status] : [];

  const limited: Column<MemberRow>[] = [
    {
      header: "Nama",
      cell: (row) => (
        <>
          <span className="block font-semibold">{nameOf(row)}</span>
          {samePhone(row)}
        </>
      ),
    },
    ...identification,
    { header: "WA", cell: (row) => orEmpty(phoneOf(row)) },
    { header: "Usaha", cell: (row) => orEmpty(detailOf(row, "businessName")) },
    { header: "Jenis bisnis", cell: (row) => orEmpty(detailOf(row, "sector")) },
    { header: "Kota", cell: (row) => orEmpty(placeOf(row)?.city ?? null) },
    { header: "Provinsi", cell: (row) => orEmpty(placeOf(row)?.province ?? null) },
    ...(seesClients ? [] : status),
  ];
  /** Kosong bagi klien tanpa akun. */
  const only = (header: string, cell: (member: FullMember) => ReactNode): Column<MemberRow> => ({
    header,
    cell: ({ member }) => (member?.view === "full" ? cell(member) : "—"),
  });
  const full: Column<MemberRow>[] = [
    {
      header: "Nama",
      cell: (row) => (
        <>
          <span className="block font-semibold desktop:min-w-40">{nameOf(row)}</span>
          {row.member?.view === "full" && (
            <span className="block text-small text-ink-soft [overflow-wrap:anywhere]">
              {row.member.email}
            </span>
          )}
          {samePhone(row)}
        </>
      ),
    },
    ...identification,
    { header: "WA", cell: (row) => orEmpty(phoneOf(row)) },
    {
      header: "Usaha",
      cell: (row) => (
        <>
          <span className="block">{orEmpty(detailOf(row, "businessName"))}</span>
          {row.member?.view === "full" && row.member.businessAddress && (
            <span className="block text-small text-ink-soft">{row.member.businessAddress}</span>
          )}
        </>
      ),
    },
    { header: "Jenis bisnis", cell: (row) => orEmpty(detailOf(row, "sector")) },
    {
      header: "Domisili",
      cell: (row) => {
        const place = placeOf(row);
        const district = row.member?.view === "full" ? row.member.districtName : null;
        return (
          <span className="block desktop:min-w-40">
            {orEmpty([place?.city, place?.province].filter(Boolean).join(", ") || null)}
            {district && <span className="block text-small text-ink-soft">{district}</span>}
          </span>
        );
      },
    },
    only("Tanggal daftar", ({ registeredOn }) => (
      <span className="whitespace-nowrap">{formatDay(registeredOn)}</span>
    )),
    ...(seesClients ? [] : status),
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
