import { FilterSelect } from "@/components/atoms/Select";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SearchInput } from "@/components/molecules/SearchField";
import { Toolbar } from "@/components/organisms/Toolbar";
import { ApiError } from "@/lib/api-client";
import { useProvinces } from "@/lib/regions";
import { useMemberSectors } from "../../api";

/** Sama dengan bawaan `memberSearchSchema`. */
export const defaultFilters = { status: "all", province: "", sector: "", sort: "name:asc" };
type Filters = typeof defaultFilters;

const statuses = [
  { value: "all", label: "Semua status" },
  { value: "active", label: "Aktif" },
  { value: "disabled", label: "Nonaktif" },
];
const sorts = [
  { value: "name:asc", label: "Nama A–Z" },
  { value: "createdAt:desc", label: "Terbaru mendaftar" },
];

type Props = {
  filters: Filters;
  /** Kata pencarian. Tidak pernah ditulis ke alamat. */
  search: string;
  /** Boleh melihat email, kecamatan, dan waktu daftar. */
  seesAll: boolean;
  onSearch: (search: string) => void;
  onChange: (changes: Partial<Filters>) => void;
};

export function MemberFilters({ filters, search, seesAll, onSearch, onChange }: Props) {
  const provinces = useProvinces();
  const sectors = useMemberSectors();
  // Penolakan akses sudah dijelaskan di tempat daftarnya.
  const failed = [provinces, sectors].find(
    ({ error }) => error && !(error instanceof ApiError && error.status === 403),
  );
  return (
    <>
      <Toolbar manyFilters>
        <SearchInput
          label={
            seesAll
              ? "Cari nama, WA, usaha, email, atau wilayah"
              : "Cari nama, WA, usaha, atau kota"
          }
          value={search}
          onChange={onSearch}
        />
        <FilterSelect
          label="Status"
          value={filters.status}
          choices={statuses}
          onChange={(status) => onChange({ status })}
        />
        <FilterSelect
          label="Provinsi"
          value={filters.province}
          choices={[
            { value: "", label: "Semua provinsi" },
            ...(provinces.data ?? []).map(({ code, name }) => ({ value: code, label: name })),
          ]}
          onChange={(province) => onChange({ province })}
        />
        <FilterSelect
          label="Jenis bisnis"
          value={filters.sector}
          choices={[
            { value: "", label: "Semua jenis bisnis" },
            ...(sectors.data ?? []).map(({ id, label }) => ({ value: id, label })),
          ]}
          onChange={(sector) => onChange({ sector })}
        />
        {seesAll && (
          <FilterSelect
            label="Urutkan"
            value={filters.sort}
            choices={sorts}
            onChange={(sort) => onChange({ sort })}
          />
        )}
      </Toolbar>
      {failed && (
        <div className="mb-4">
          <ErrorNotice error={failed.error} onRetry={() => failed.refetch()} />
        </div>
      )}
    </>
  );
}
