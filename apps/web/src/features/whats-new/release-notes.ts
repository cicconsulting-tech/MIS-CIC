import type { Permission, Scope } from "@cic/contracts";

export type CanView = (permission: Permission, scope: Scope) => boolean;

export type ReleaseNote = {
  id: string;
  releasedOn: string;
  category: string;
  title: string;
  description: string;
  relevantTo?: (can: CanView) => boolean;
};

// Pembaruan berikut tersedia pada rilis production 26 Desember 2026.
// Gunakan ID yang sama saat memperbaiki redaksi catatan yang sudah diterbitkan.
export const releaseNotes: readonly ReleaseNote[] = [
  {
    id: "client-follow-ups",
    releasedOn: "2026-12-26",
    category: "Klien",
    title: "Jadwal Follow Up klien",
    description: "Lihat jadwal dan status Follow Up di detail klien.",
    relevantTo: (can) => can("clients.read", "all") && can("clients.notes.read", "all"),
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

export function visibleReleaseNotes(notes: readonly ReleaseNote[], can: CanView) {
  return notes
    .filter((note) => !note.relevantTo || note.relevantTo(can))
    .sort((a, b) => b.releasedOn.localeCompare(a.releasedOn));
}
