import {
  type CentralProjectDetail,
  changeProjectStatusSchema,
  type DelegableGroup,
  delegableGroupSchema,
  type ProjectStatus,
  setDelegationSchema,
  updateProjectSchema,
} from "@cic/contracts";
import { useState } from "react";
import { useForm } from "react-hook-form";
import type { Choice } from "@/components/atoms/Select";
import {
  CheckboxGroup,
  SelectField,
  TextAreaField,
  TextField,
} from "@/components/molecules/FormField";
import { useProjectCandidates } from "../../api";
import { groupLabels, statusLabels } from "../../labels";
import { OptionPicker } from "../OptionPicker";
import { ActionDialog } from "./ActionDialog";

/** Versinya dari saat dibuka, supaya perubahan orang lain tidak tertimpa tanpa terlihat. */
type Props = { project: CentralProjectDetail; version: number; onClose: () => void };

export function EditDialog({ project, version, onClose }: Props) {
  const [name, setName] = useState(project.central.name);
  const [startsOn, setStartsOn] = useState(project.startsOn ?? "");
  const [targetEndsOn, setTargetEndsOn] = useState(project.targetEndsOn ?? "");
  return (
    <ActionDialog
      projectId={project.id}
      title="Ubah proyek"
      confirmLabel="Simpan"
      done="Perubahan disimpan."
      onClose={onClose}
      changeOf={() => {
        const input = updateProjectSchema.safeParse({
          version,
          name,
          startsOn: startsOn || null,
          targetEndsOn: targetEndsOn || null,
        });
        return input.success
          ? { kind: "update", input: input.data }
          : (input.error.issues[0]?.message ?? "Periksa isiannya.");
      }}
    >
      <TextField
        label="Nama proyek"
        autoComplete="off"
        hint="Sebaiknya tidak memuat nama usaha klien."
        value={name}
        onChange={({ target }) => setName(target.value)}
      />
      <TextField
        label="Tanggal mulai"
        type="date"
        value={startsOn}
        onChange={({ target }) => setStartsOn(target.value)}
      />
      <TextField
        label="Target selesai"
        type="date"
        value={targetEndsOn}
        onChange={({ target }) => setTargetEndsOn(target.value)}
      />
    </ActionDialog>
  );
}

const consequences: Partial<Record<ProjectStatus, string>> = {
  completed:
    "Proyek yang selesai tidak bisa diubah atau dibuka lagi. Anggotanya tetap bisa membacanya.",
  cancelled:
    "Proyek yang dibatalkan tidak bisa diubah atau dibuka lagi. Anggotanya tetap bisa membacanya.",
};

export function StatusDialog({ to, project, version, onClose }: Props & { to: ProjectStatus }) {
  const [reason, setReason] = useState("");
  const needsReason = to === "on_hold" || to === "cancelled";
  const { label } = statusLabels[to];
  return (
    <ActionDialog
      projectId={project.id}
      title={`Ubah status menjadi ${label}?`}
      confirmLabel={`Jadikan ${label}`}
      done={`Status proyek: ${label}.`}
      danger={to === "cancelled"}
      onClose={onClose}
      changeOf={() => {
        const input = changeProjectStatusSchema.safeParse({
          version,
          status: to,
          ...(reason.trim() && { reason }),
        });
        return input.success
          ? { kind: "status", input: input.data }
          : (input.error.issues[0]?.message ?? "Tulis alasannya.");
      }}
    >
      <p>{consequences[to] ?? "Tahap klien di CRM tidak ikut berubah."}</p>
      {needsReason && (
        <TextAreaField
          label="Alasan"
          value={reason}
          onChange={({ target }) => setReason(target.value)}
        />
      )}
    </ActionDialog>
  );
}

const memberRoles = [
  { value: "consultant", label: "Konsultan" },
  { value: "qa", label: "QA" },
];

export function AddMemberDialog({ project, version, onClose }: Props) {
  const [role, setRole] = useState<"consultant" | "qa">("consultant");
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<Choice | null>(null);
  const candidates = useProjectCandidates(role, search);
  return (
    <ActionDialog
      projectId={project.id}
      title="Tambah anggota"
      confirmLabel="Tambahkan"
      done="Anggota ditambahkan."
      onClose={onClose}
      changeOf={() =>
        person
          ? { kind: "members", input: { version, userId: person.value, role } }
          : "Pilih orangnya."
      }
    >
      <SelectField
        label="Peran"
        choices={memberRoles}
        value={role}
        onChange={({ target }) => {
          setRole(target.value === "qa" ? "qa" : "consultant");
          setPerson(null);
        }}
      />
      <OptionPicker
        label="Orang"
        searchLabel="Cari nama"
        hint="Menjadi anggota tidak membuka data klien."
        options={candidates}
        search={search}
        onSearch={setSearch}
        value={person}
        onChange={setPerson}
      />
    </ActionDialog>
  );
}

export function ChangeLeadDialog({ project, version, onClose }: Props) {
  const [search, setSearch] = useState("");
  const [person, setPerson] = useState<Choice | null>(null);
  const [previousLead, setPreviousLead] = useState<"consultant" | "leave">("consultant");
  const candidates = useProjectCandidates("lead", search);
  return (
    <ActionDialog
      projectId={project.id}
      title="Ganti ketua"
      confirmLabel="Ganti ketua"
      done="Ketua proyek diganti."
      onClose={onClose}
      changeOf={() =>
        person
          ? { kind: "lead", input: { version, userId: person.value, previousLead } }
          : "Pilih ketua yang baru."
      }
    >
      <OptionPicker
        label="Ketua baru"
        searchLabel="Cari konsultan yang bersedia"
        options={candidates}
        search={search}
        onSearch={setSearch}
        value={person}
        onChange={setPerson}
      />
      <SelectField
        label={`Sesudah diganti, ${project.leadName}`}
        choices={[
          { value: "consultant", label: "Tetap di proyek sebagai konsultan" },
          { value: "leave", label: "Keluar dari proyek" },
        ]}
        value={previousLead}
        onChange={({ target }) =>
          setPreviousLead(target.value === "leave" ? "leave" : "consultant")
        }
      />
    </ActionDialog>
  );
}

export function RemoveMemberDialog({
  member,
  project,
  version,
  onClose,
}: Props & { member: { memberId: string; name: string } }) {
  return (
    <ActionDialog
      projectId={project.id}
      title={`Keluarkan ${member.name}?`}
      confirmLabel="Keluarkan"
      done="Anggota dikeluarkan."
      danger
      onClose={onClose}
      changeOf={() => ({ kind: "remove", memberId: member.memberId, input: { version } })}
    >
      <p>Aksesnya ke proyek ini berhenti saat itu juga. Riwayat keanggotaannya tetap tersimpan.</p>
    </ActionDialog>
  );
}

export type Delegate = { memberId: string; name: string; groups: readonly DelegableGroup[] };

/** Isinya menggantikan seluruh akses orang itu di proyek ini. Tanpa pilihan berarti dicabut. */
export function DelegationDialog({
  member,
  project,
  version,
  onClose,
}: Props & { member: Delegate }) {
  const form = useForm({ defaultValues: { groups: [...member.groups] } });
  const groups = form.watch("groups");
  const [reason, setReason] = useState("");
  const revokes = groups.length === 0 && member.groups.length > 0;
  return (
    <ActionDialog
      projectId={project.id}
      title={`Akses data klien untuk ${member.name}`}
      confirmLabel={revokes ? "Cabut akses" : "Simpan akses"}
      done={revokes ? "Akses data klien dicabut." : "Akses data klien disimpan."}
      danger={revokes}
      onClose={onClose}
      changeOf={() => {
        const input = setDelegationSchema.safeParse({ version, groups, reason });
        return input.success
          ? { kind: "delegation", memberId: member.memberId, input: input.data }
          : (input.error.issues[0]?.message ?? "Periksa isiannya.");
      }}
    >
      <p>
        Hanya berlaku untuk orang ini, di proyek ini. Aksesnya berhenti sendiri saat proyek ditutup,
        ia keluar, atau kliennya berhenti, dan tidak kembali dengan sendirinya.
      </p>
      <CheckboxGroup
        label="Data yang boleh dibuka"
        hint="Tanpa pilihan berarti tanpa akses. Data keuangan tidak bisa didelegasikan."
        choices={delegableGroupSchema.options.map((value) => ({
          value,
          label: groupLabels[value],
        }))}
        {...form.register("groups")}
      />
      <TextAreaField
        label="Alasan"
        hint="Tidak masuk Riwayat Aktivitas. Jangan menulis data klien di sini."
        value={reason}
        onChange={({ target }) => setReason(target.value)}
      />
    </ActionDialog>
  );
}
