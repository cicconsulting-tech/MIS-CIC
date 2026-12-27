import { Plus } from "lucide-react";
import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { Button } from "@/components/atoms/Button";
import { FilterSelect } from "@/components/atoms/Select";
import { PageHeader } from "@/components/molecules/PageHeader";
import { SearchInput } from "@/components/molecules/SearchField";
import { Toolbar } from "@/components/organisms/Toolbar";
import { useListParams } from "@/lib/list-params";
import { useAccountNavigate, useAuthorizationKey } from "@/session/private-data";
import { useCan } from "@/session/session";
import { useProjects } from "./api";
import { ProjectDetailPanel } from "./components/ProjectDetail";
import { ProjectForm } from "./components/ProjectForm";
import { ProjectTable } from "./components/ProjectTable";
import { statusLabels } from "./labels";

const statuses = [
  { value: "all", label: "Semua status" },
  ...Object.entries(statusLabels).map(([value, { label }]) => ({ value, label })),
];

/** Seluruh layar, termasuk formulir yang terbuka, dibuang saat pengguna atau izinnya berganti. */
export default function ProjectsPage() {
  return <ProjectsScreen key={useAuthorizationKey()} />;
}

/** Rincian dibuka di atas daftar lewat `/app/proyek/:id`, dengan saringan tetap di alamat. */
function ProjectsScreen() {
  const { id } = useParams();
  const { search: address } = useLocation();
  const navigate = useAccountNavigate();
  const can = useCan();
  const { params, update } = useListParams({ status: "all" });
  // Kata pencarian bisa berisi nama klien, jadi hanya di memori layar ini, tidak di alamat halaman.
  const { page, pageSize, status } = params;
  const [q, setQ] = useState("");
  const [adding, setAdding] = useState(false);
  const projects = useProjects({ page, pageSize, status, q });
  const detailOf = (target: string) => ({ pathname: `/app/proyek/${target}`, search: address });

  return (
    <>
      <PageHeader
        title="Proyek"
        description="Tim yang mengerjakan setiap klien, beserta statusnya."
        actions={
          can("projects.manage", "all") && (
            <Button onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" className="size-4" />
              Proyek
            </Button>
          )
        }
      />
      <Toolbar>
        <SearchInput
          label="Cari kode, nama proyek, atau klien"
          value={q}
          onChange={(text) => {
            setQ(text);
            // Hasil baru selalu dimulai dari halaman pertama.
            update({});
          }}
        />
        <FilterSelect
          label="Status"
          value={status}
          choices={statuses}
          onChange={(next) => update({ status: next })}
        />
      </Toolbar>
      <ProjectTable
        query={projects}
        emptyMessage={q || status !== "all" ? "Tidak ada proyek yang cocok." : "Belum ada proyek."}
        detailOf={detailOf}
        onOpen={(target) => navigate(detailOf(target))}
        onPageChange={(next) => update({ page: next })}
        onPageSizeChange={(size) => update({ pageSize: size })}
      />
      {adding && (
        <ProjectForm
          onClose={() => setAdding(false)}
          onCreated={(created) => {
            setAdding(false);
            navigate(detailOf(created));
          }}
        />
      )}
      {id && !adding && (
        <ProjectDetailPanel
          key={id}
          id={id}
          onClose={() => navigate({ pathname: "/app/proyek", search: address })}
        />
      )}
    </>
  );
}
