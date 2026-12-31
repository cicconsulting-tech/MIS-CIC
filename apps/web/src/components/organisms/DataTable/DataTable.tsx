import type { Page } from "@cic/contracts";
import type { UseQueryResult } from "@tanstack/react-query";
import { Inbox } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { LoadingSkeleton } from "@/components/atoms/Skeleton";
import { EmptyState } from "@/components/molecules/EmptyState";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { Pagination } from "./Pagination";

export type Column<Row> = { header: string; cell: (row: Row) => ReactNode };

type Props<Row> = {
  /** Dibaca pembaca layar, misalnya "Daftar pengguna". */
  caption: string;
  query: UseQueryResult<Page<Row>>;
  columns: readonly Column<Row>[];
  emptyMessage: string;
  onPageChange: (page: string) => void;
  /** Bila diisi, muncul pilihan 10, 25, atau 50 baris sesuai `listQuerySchema`. */
  onPageSizeChange?: (pageSize: string) => void;
  /**
   * Jalan pintas untuk tetikus dan sentuhan. Baris wajib punya link atau tombol dengan tujuan yang
   * sama, supaya bisa dibuka lewat papan ketik dan pembaca layar.
   */
  onRowClick?: (row: Row) => void;
};

/** Tabel di desktop, kartu di HP. Sudah mengurus keadaan memuat, gagal, kosong, dan halaman. */
export function DataTable<Row extends { id: string }>(props: Props<Row>) {
  const { caption, query, columns, emptyMessage, onPageChange, onPageSizeChange, onRowClick } =
    props;
  // Halaman di luar jangkauan, misalnya setelah baris terakhir di halaman itu dinonaktifkan atau dari
  // URL lama: pindah ke halaman terakhir yang ada. Menunggu data sungguhan, bukan data halaman sebelumnya.
  const meta = query.data?.meta;
  const beyondLastPage =
    query.isSuccess &&
    !query.isPlaceholderData &&
    query.data.data.length === 0 &&
    meta !== undefined &&
    meta.page > 1;
  const lastPageNumber = meta ? Math.max(1, Math.ceil(meta.total / meta.pageSize)) : 1;
  const changePage = useRef(onPageChange);
  changePage.current = onPageChange;
  useEffect(() => {
    if (beyondLastPage) changePage.current(String(lastPageNumber));
  }, [beyondLastPage, lastPageNumber]);

  if (query.isPending || beyondLastPage) return <LoadingSkeleton variant="table" rows={5} />;
  if (query.isError) return <ErrorNotice error={query.error} onRetry={() => query.refetch()} />;

  const { data: rows } = query.data;
  if (rows.length === 0) return <EmptyState icon={Inbox} title={emptyMessage} />;
  return (
    <div
      aria-busy={query.isPlaceholderData}
      className="transition-opacity aria-busy:opacity-60 desktop:rounded-card desktop:border desktop:border-line desktop:bg-surface"
    >
      {/* Layar yang tidak cukup lebar menggulir tabelnya saja, bukan seluruh halaman. */}
      <div className="desktop:overflow-x-auto desktop:rounded-t-card">
        <table className="w-full text-left max-desktop:block desktop:text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead className="border-b border-line bg-canvas text-xs text-ink-soft max-desktop:sr-only">
            <tr>
              {columns.map(({ header }) => (
                <th
                  key={header}
                  scope="col"
                  className="px-4 py-2.5 font-semibold whitespace-nowrap"
                >
                  {header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="desktop:divide-y desktop:divide-line max-desktop:grid max-desktop:gap-3">
            {rows.map((row) => (
              <tr
                key={row.id}
                className={`max-desktop:block max-desktop:rounded-card max-desktop:border max-desktop:border-line max-desktop:bg-surface max-desktop:p-4 ${onRowClick ? "cursor-pointer hover:bg-brand-soft/40" : ""}`}
                {...(onRowClick && {
                  onClick: ({ target }) => {
                    const inner = target instanceof Element && target.closest("a, button");
                    // Menyorot teks untuk disalin bukan klik.
                    if (!inner && !window.getSelection()?.toString()) onRowClick(row);
                  },
                })}
              >
                {/* Di HP kolom pertama menjadi judul kartunya; sisanya label dan nilai. */}
                {columns.map(({ header, cell }) => (
                  <td
                    key={header}
                    className="group/sel break-words desktop:px-4 desktop:py-2.5 max-desktop:flex max-desktop:justify-between max-desktop:gap-4 max-desktop:py-1 max-desktop:first:mb-2 max-desktop:first:border-b max-desktop:first:border-line max-desktop:first:pt-0 max-desktop:first:pb-3"
                  >
                    <span
                      aria-hidden="true"
                      className="shrink-0 text-sm text-ink-soft group-first/sel:hidden desktop:hidden"
                    >
                      {header}
                    </span>
                    <span className="min-w-0 max-desktop:text-right max-desktop:group-first/sel:text-left">
                      {cell(row)}
                    </span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination
        meta={query.data.meta}
        lastPage={lastPageNumber}
        onPageChange={onPageChange}
        {...(onPageSizeChange ? { onPageSizeChange } : {})}
      />
    </div>
  );
}
