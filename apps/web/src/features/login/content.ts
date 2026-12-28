import { ClipboardList, FolderKanban, UsersRound } from "lucide-react";
import type { AuthPanel } from "@/components/templates/AuthLayout";

/** Hanya yang sudah ada di aplikasi, dan tidak menjanjikan menu yang tidak dimiliki semua peran. */
export const internalPanel: AuthPanel = {
  title: "Ruang Kerja Internal & Manajemen Konsultasi",
  lead: "Satu ruang kerja untuk tim dan konsultan CORe ISEC.",
  items: [
    {
      icon: ClipboardList,
      title: "Manajemen Klien",
      detail: "Data klien dan tahap pendampingannya dalam satu papan.",
    },
    {
      icon: FolderKanban,
      title: "Manajemen Proyek",
      detail: "Tim, status, dan target setiap proyek pendampingan.",
    },
    {
      icon: UsersRound,
      title: "Manajemen Konsultan",
      detail: "Profil, keahlian, dan wilayah tugas konsultan.",
    },
  ],
  note: "Akses mengikuti peran pengguna.",
};
