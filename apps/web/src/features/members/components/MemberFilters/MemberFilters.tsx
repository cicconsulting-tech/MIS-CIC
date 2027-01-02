import { FilterSelect } from "@/components/atoms/Select";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { SearchInput } from "@/components/molecules/SearchField";
import { Toolbar } from "@/components/organisms/Toolbar";
import { ApiError } from "@/lib/api-client";
import { useProvinces } from "@/lib/regions";
import { useMemberSectors, useStageOptions } from "../../api";

/** Sama dengan bawaan `memberDirectorySearchSchema`. */
export const defaultFilters = {
  kind: "all",
  status: "all",
  stage: "",
  province: "",
  sector: "",
  archive: "active",
  sort: "name:asc",
};
type Filters = typeof defaultFilters;

const kinds = [
  { value: "all", label: "Member dan klien" },
  { value: "member", label: "Member tanpa data klien" },
  { value: "member_client", label: "Member yang menjadi klien" },
  { value: "client", label: "Klien tanpa akun" },
];
const archives = [
  { value: "active", label: "Tidak terarsip" },
  { value: "archived", label: "Klien terarsip" },
];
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
  /** Boleh melihat klien, jadi boleh menyaring menurut datanya. */
  seesClients: boolean;
  onSearch: (search: string) => void;
  onChange: (changes: Partial<Filters>) => void;
};

export function MemberFilters(props: Props) {
  const { filters, search, seesAll, seesClients, onSearch, onChange } = props;
  const stages = useStageOptions(seesClients);
  const provinces = useProvinces();
  const sectors = useMemberSectors();
  // Penolakan akses sudah dijelaskan di tempat daftarnya.
  const failed = [provinces, sectors, stages].find(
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
        {seesClients && (
          <FilterSelect
            label="Tampilkan"
            value={filters.kind}
            choices={kinds}
            onChange={(kind) => onChange({ kind })}
          />
        )}
        <FilterSelect
          label="Status"
          value={filters.status}
          choices={statuses}
          onChange={(status) => onChange({ status })}
        />
        {seesClients && (
          <FilterSelect
            label="Tahap klien"
            value={filters.stage}
            choices={[
              { value: "", label: "Semua tahap" },
              ...(stages.data ?? []).map(({ id, label }) => ({ value: id, label })),
            ]}
            onChange={(stage) => onChange({ stage })}
          />
        )}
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
        {seesClients && (
          <FilterSelect
            label="Arsip"
            value={filters.archive}
            choices={archives}
            onChange={(archive) => onChange({ archive })}
          />
        )}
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
