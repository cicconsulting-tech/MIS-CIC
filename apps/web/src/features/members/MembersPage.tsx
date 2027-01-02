import type { FullMember } from "@cic/contracts";
import { useState } from "react";
import { useLocation } from "react-router";
import { Button } from "@/components/atoms/Button";
import { PageHeader } from "@/components/molecules/PageHeader";
import { useBulkOperation } from "@/lib/import/use-bulk-operation";
import { useListParams } from "@/lib/list-params";
import { TURNSTILE_SETTINGS } from "@/lib/turnstile-settings";
import { useAuthorizationKey } from "@/session/private-data";
import { useCan } from "@/session/session";
import { useMembers } from "./api";
import { MemberCreateDialog } from "./components/MemberCreateDialog";
import { defaultFilters, MemberFilters } from "./components/MemberFilters";
import { MemberImport } from "./components/MemberImport";
import { MemberStatusDialog } from "./components/MemberStatusDialog";
import { MemberTable } from "./components/MemberTable";
import { RegistrationPolicyDialog } from "./components/RegistrationPolicyDialog";

/**
 * Aturan keamanan pengaturan pendaftaran melekat pada dokumennya, jadi keluar dari sana selalu memuat
 * dokumen baru. Dimuat langsung, bukan lewat router: `keepDocumentPolicy` akan mengosongkan layar
 * dulu, sedangkan browser menahan gambar terakhir sampai halaman barunya siap.
 */
const leaveSettings = () => window.location.assign("/app/member");

/** Seluruh layar, termasuk konfirmasi yang terbuka, dibuang saat pengguna atau izinnya berganti. */
export default function MembersPage() {
  return <MembersScreen key={useAuthorizationKey()} />;
}

function MembersScreen() {
  const can = useCan();
  const seesAll = can("members.contact.read", "all");
  const seesClients = can("clients.read", "all");
  const importIsOpen = useBulkOperation("import");
  const canImport = importIsOpen && can("members.manage", "all");
  const { params, update } = useListParams(defaultFilters);
  // Kata pencarian bisa berisi nama atau nomor telepon, jadi hanya di memori layar ini.
  const { q: _ignored, page, pageSize, status, province, sector } = params;
  // Begitu juga saringan klien bagi yang tidak boleh melihat klien.
  const { kind, stage, archive } = seesClients ? params : defaultFilters;
  // Urutan waktu daftar di alamat yang dibagikan diabaikan bagi yang tidak berhak.
  const sort = seesAll ? params.sort : defaultFilters.sort;
  const filters = { kind, status, stage, province, sector, archive, sort };
  const [q, setQ] = useState("");
  const [changing, setChanging] = useState<FullMember | null>(null);
  const [dialog, setDialog] = useState<"create" | "registration" | null>(null);
  const showsRegistration = useLocation().pathname === TURNSTILE_SETTINGS;
  const [problem, setProblem] = useState<string | null>(null);
  const members = useMembers({ ...filters, page, pageSize, q });
  const isFiltered =
    q !== "" ||
    Object.entries(defaultFilters).some(
      ([name, value]) => name !== "sort" && filters[name as keyof typeof filters] !== value,
    );

  return (
    <>
      <PageHeader
        title="Member"
        description={
          seesClients
            ? "Semua Member dan klien dalam satu daftar, termasuk klien yang belum punya akun."
            : "Daftar akun Member dan statusnya."
        }
        actions={
          <>
            {can("registration.manage", "all") && (
              <Button variant="secondary" onClick={() => setDialog("registration")}>
                Pengaturan pendaftaran
              </Button>
            )}
            {canImport && <MemberImport />}
            {can("members.manage", "all") && (
              <Button onClick={() => setDialog("create")}>Tambah Member</Button>
            )}
          </>
        }
      />
      {dialog === "create" && <MemberCreateDialog onClose={() => setDialog(null)} />}
      {showsRegistration ? (
        <RegistrationPolicyDialog onClose={leaveSettings} />
      ) : (
        dialog === "registration" && (
          <RegistrationPolicyDialog
            challengeHref={TURNSTILE_SETTINGS}
            onClose={() => setDialog(null)}
          />
        )
      )}
      <MemberFilters
        filters={filters}
        search={q}
        seesAll={seesAll}
        seesClients={seesClients}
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
        seesClients={seesClients}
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
