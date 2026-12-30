import type { FullMember } from "@cic/contracts";
import { useState } from "react";
import { useLocation } from "react-router";
import { Button, ButtonLink } from "@/components/atoms/Button";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useBulkOperation } from "@/lib/import/use-bulk-operation";
import { useListParams } from "@/lib/list-params";
import { useAccountNavigate, useAuthorizationKey } from "@/session/private-data";
import { useCan } from "@/session/session";
import { useMembers } from "./api";
import { MemberCreateDialog } from "./components/MemberCreateDialog";
import { defaultFilters, MemberFilters } from "./components/MemberFilters";
import { MemberImport } from "./components/MemberImport";
import { MemberStatusDialog } from "./components/MemberStatusDialog";
import { MemberTable } from "./components/MemberTable";
import { RegistrationPolicyDialog } from "./components/RegistrationPolicyDialog";

/**
 * Alamat tersendiri, karena hanya dokumen yang dimuat dari sini yang boleh memuat Turnstile
 * (`public/_headers`). Tombolnya karena itu link biasa, bukan perpindahan di dalam aplikasi.
 */
const SETTINGS = "/app/member/pendaftaran";

/** Seluruh layar, termasuk konfirmasi yang terbuka, dibuang saat pengguna atau izinnya berganti. */
export default function MembersPage() {
  return <MembersScreen key={useAuthorizationKey()} />;
}

function MembersScreen() {
  const can = useCan();
  const seesAll = can("members.contact.read", "all");
  const importIsOpen = useBulkOperation("import");
  const canImport = importIsOpen && can("members.manage", "all");
  const { params, update } = useListParams(defaultFilters);
  // Kata pencarian bisa berisi nama atau nomor telepon, jadi hanya di memori layar ini.
  const { q: _ignored, page, pageSize, status, province, sector } = params;
  // Urutan waktu daftar di alamat yang dibagikan diabaikan bagi yang tidak berhak.
  const sort = seesAll ? params.sort : defaultFilters.sort;
  const filters = { status, province, sector, sort };
  const [q, setQ] = useState("");
  const [changing, setChanging] = useState<FullMember | null>(null);
  const [dialog, setDialog] = useState<"create" | null>(null);
  const navigate = useAccountNavigate();
  const showsRegistration = useLocation().pathname === SETTINGS;
  const [problem, setProblem] = useState<string | null>(null);
  const members = useMembers({ ...filters, page, pageSize, q });
  const isFiltered = q !== "" || status !== "all" || province !== "" || sector !== "";

  return (
    <>
      <PageHeader
        title="Member"
        description="Daftar akun Member dan statusnya."
        actions={
          <>
            {can("registration.manage", "all") && (
              <ButtonLink variant="secondary" href={SETTINGS}>
                Pengaturan pendaftaran
              </ButtonLink>
            )}
            {canImport && <MemberImport />}
            {can("members.manage", "all") && (
              <Button onClick={() => setDialog("create")}>Tambah Member</Button>
            )}
          </>
        }
      />
      {dialog === "create" && <MemberCreateDialog onClose={() => setDialog(null)} />}
      {showsRegistration && (
        <RegistrationPolicyDialog onClose={() => navigate({ pathname: "/app/member" })} />
      )}
      <MemberFilters
        filters={filters}
        search={q}
        seesAll={seesAll}
        onSearch={(text) => {
          setQ(text);
          // Hasil baru selalu dimulai dari halaman pertama.
          update({});
        }}
        onChange={update}
      />
      {problem && (
        <p role="alert" className="mb-4 text-danger">
          {problem}
        </p>
      )}
      <MemberTable
        query={members}
        seesAll={seesAll}
        emptyMessage={isFiltered ? "Tidak ada member yang cocok." : "Belum ada member."}
        onChangeStatus={
          seesAll && can("members.manage", "all")
            ? (member) => {
                setProblem(null);
                setChanging(member);
              }
            : null
        }
        onPageChange={(next) => update({ page: next })}
        onPageSizeChange={(size) => update({ pageSize: size })}
      />
      {changing && (
        <MemberStatusDialog
          key={changing.id}
          member={changing}
          onProblem={setProblem}
          onClose={() => setChanging(null)}
        />
      )}
    </>
  );
}
