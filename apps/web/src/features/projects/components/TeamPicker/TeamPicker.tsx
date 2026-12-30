import { useState } from "react";
import { Button } from "@/components/atoms/Button";
import { SelectField } from "@/components/molecules/FormField";
import { type AddableRole, memberRoles } from "../../labels";
import { ConsultantPicker } from "../ConsultantPicker";

export type TeamMember = { userId: string; label: string; role: AddableRole };

type Props = {
  team: readonly TeamMember[];
  onChange: (team: TeamMember[]) => void;
  /** Ketuanya memegang satu peran saja, jadi tidak bisa dipilih lagi di sini. */
  leadUserId: string;
  error?: string | undefined;
};

/** Anggota selain ketua. Memilih orangnya langsung memasukkannya ke tim. */
export function TeamPicker({ team, onChange, leadUserId, error }: Props) {
  const [role, setRole] = useState<AddableRole>("consultant");
  const [problem, setProblem] = useState<string | null>(null);
  /** Saringannya baru tampil saat dibutuhkan, supaya tidak tertukar dengan saringan ketua. */
  const [isAdding, setAdding] = useState(false);

  function add(userId: string, label: string) {
    const isTaken = userId === leadUserId || team.some((member) => member.userId === userId);
    setProblem(isTaken ? `${label} sudah ada di proyek ini.` : null);
    if (!isTaken) onChange([...team, { userId, label, role }]);
  }

  return (
    <fieldset className="grid gap-2 border-t border-line pt-3">
      <legend className="sr-only">Anggota tim</legend>
      <p className="font-medium" aria-hidden="true">
        Anggota tim (opsional)
      </p>
      {team.length > 0 && (
        <ul aria-label="Anggota yang dipilih" className="divide-y divide-line">
          {team.map(({ userId, label, role: chosen }) => (
            <li key={userId} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span className="min-w-0">
                {label}
                <span className="block text-small text-ink-soft">
                  {memberRoles.find(({ value }) => value === chosen)?.label}
                </span>
              </span>
              <Button
                variant="secondary"
                size="sm"
                aria-label={`Keluarkan ${label} dari tim`}
                onClick={() => {
                  setProblem(null);
                  onChange(team.filter((member) => member.userId !== userId));
                }}
              >
                Keluarkan
              </Button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {isAdding ? (
        <>
          <SelectField
            label="Peran anggota"
            choices={memberRoles}
            value={role}
            onChange={({ target }) => setRole(target.value === "qa" ? "qa" : "consultant")}
          />
          <ConsultantPicker
            // Saringan dan pencarian peran sebelumnya tidak berlaku lagi.
            key={role}
            projectRole={role}
            label="Tambah anggota"
            searchLabel="Cari nama anggota"
            hint="Menjadi anggota tidak membuka data klien."
            value={null}
            onChange={(choice) => choice && add(choice.value, choice.label)}
            error={problem ?? undefined}
          />
        </>
      ) : (
        <Button variant="secondary" onClick={() => setAdding(true)}>
          Tambah anggota tim
        </Button>
      )}
    </fieldset>
  );
}
