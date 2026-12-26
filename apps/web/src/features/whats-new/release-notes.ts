import type { Permission } from "@cic/contracts";

export type ReleaseNote = {
  id: string;
  releasedOn: string;
  category: string;
  title: string;
  description: string;
  relevantTo?: Permission;
};

// Pembaruan berikut tersedia pada rilis production 26 Desember 2026.
// Gunakan ID yang sama saat memperbaiki redaksi catatan yang sudah diterbitkan.
export const releaseNotes: readonly ReleaseNote[] = [
  {
    id: "client-follow-ups",
    releasedOn: "2026-12-26",
    category: "Klien",
    title: "Jadwal tindak lanjut klien",
    description: "Lihat jadwal tindak lanjut dan catat penyelesaiannya dari detail klien.",
    relevantTo: "clients.notes.read",
  },
  {
    id: "signed-in-devices",
    releasedOn: "2026-12-26",
    category: "Akun",
    title: "Perangkat yang sedang masuk",
    description:
      "Buka Perangkat masuk dari menu akun untuk melihat dan mengeluarkan perangkat lain.",
  },
];

export function visibleReleaseNotes(
  notes: readonly ReleaseNote[],
  permissions: readonly Permission[],
) {
  return notes
    .filter((note) => !note.relevantTo || permissions.includes(note.relevantTo))
    .sort((a, b) => b.releasedOn.localeCompare(a.releasedOn));
}
