import { useState } from "react";
import { useLocation, useParams } from "react-router";
import { FilterSelect } from "@/components/atoms/Select";
import { PageHeader } from "@/components/molecules/PageHeader";
import { SearchInput } from "@/components/molecules/SearchField";
import { Toolbar } from "@/components/organisms/Toolbar";
import { useListParams } from "@/lib/list-params";
import { useAccountNavigate, useAuthorizationKey } from "@/session/private-data";
import { useMyProjects } from "./api";
import { MyProjectDetailPanel } from "./components/MyProjectDetail";
import { MyProjectTable } from "./components/MyProjectTable";
import { statusChoices } from "./labels";

/** Seluruh layar dibuang saat pengguna atau izinnya berganti. */
export default function MyProjectsPage() {
  return <MyProjectsScreen key={useAuthorizationKey()} />;
}

/** Untuk anggota proyek. Rinciannya dibuka di atas daftar lewat `/app/proyek-saya/:id`. */
function MyProjectsScreen() {
  const { id } = useParams();
  const { search: address } = useLocation();
  const navigate = useAccountNavigate();
  const { params, update } = useListParams({ status: "all" });
  const { page, pageSize, status } = params;
  const [q, setQ] = useState("");
  const projects = useMyProjects({ page, pageSize, status, q });
  const detailOf = (target: string) => ({
    pathname: `/app/proyek-saya/${target}`,
    search: address,
  });

  return (
    <>
      <PageHeader title="Proyek Saya" description="Proyek yang Anda ikuti, beserta timnya." />
      <Toolbar>
        <SearchInput
          label="Cari kode proyek"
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
          choices={statusChoices}
          onChange={(next) => update({ status: next })}
        />
      </Toolbar>
      <MyProjectTable
        query={projects}
        emptyMessage={
          q || status !== "all"
            ? "Tidak ada proyek yang cocok."
            : "Anda belum menjadi anggota proyek mana pun."
        }
        detailOf={detailOf}
        onOpen={(target) => navigate(detailOf(target))}
        onPageChange={(next) => update({ page: next })}
        onPageSizeChange={(size) => update({ pageSize: size })}
      />
      {id && (
        <MyProjectDetailPanel
          key={id}
          id={id}
          onClose={() => navigate({ pathname: "/app/proyek-saya", search: address })}
        />
      )}
    </>
  );
}
