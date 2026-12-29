import type { ProjectRole } from "@cic/contracts";
import { useState } from "react";
import { type Choice, FilterSelect } from "@/components/atoms/Select";
import { ErrorNotice } from "@/components/molecules/ErrorNotice";
import { useProvinces } from "@/lib/regions";
import { useExpertises, useProjectCandidates } from "../../api";
import { OptionPicker } from "../OptionPicker";

type Props = {
  projectRole: ProjectRole;
  label: string;
  searchLabel: string;
  value: Choice | null;
  onChange: (choice: Choice | null) => void;
  error?: string | undefined;
  hint?: string;
};

/** Memilih orang untuk satu peran proyek. Saringannya hanya untuk konsultan; QA tidak memilikinya. */
export function ConsultantPicker({ projectRole, ...picker }: Props) {
  const [search, setSearch] = useState("");
  const [expertise, setExpertise] = useState("");
  const [province, setProvince] = useState("");
  const isConsultant = projectRole !== "qa";
  const candidates = useProjectCandidates({
    role: projectRole,
    q: search,
    ...(isConsultant && { expertise, province }),
  });
  return (
    <div className="grid gap-2">
      {isConsultant && (
        <Filters
          expertise={expertise}
          onExpertise={setExpertise}
          province={province}
          onProvince={setProvince}
        />
      )}
      <OptionPicker {...picker} options={candidates} search={search} onSearch={setSearch} />
    </div>
  );
}

type FilterProps = {
  expertise: string;
  onExpertise: (id: string) => void;
  province: string;
  onProvince: (code: string) => void;
};

function Filters({ expertise, onExpertise, province, onProvince }: FilterProps) {
  const expertises = useExpertises();
  const provinces = useProvinces();
  const failed = [expertises, provinces].find(({ isError }) => isError);
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <FilterSelect
          label="Expertise"
          value={expertise}
          choices={[{ value: "", label: "Semua expertise" }, ...(expertises.data ?? [])]}
          onChange={onExpertise}
        />
        <FilterSelect
          label="Wilayah tugas"
          value={province}
          choices={[
            { value: "", label: "Semua wilayah tugas" },
            ...(provinces.data ?? []).map(({ code, name }) => ({ value: code, label: name })),
          ]}
          onChange={onProvince}
        />
      </div>
      {failed && <ErrorNotice error={failed.error} onRetry={() => failed.refetch()} />}
    </>
  );
}
