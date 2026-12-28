import { ClipboardCheck, FileSearch, Users } from "lucide-react";
import type { AuthPanel } from "@/components/templates/AuthLayout";

/** Layanan lembaga, sama dengan halaman depan. Bukan daftar fitur portal. */
export const memberPanel: AuthPanel = {
  title: "Solusi Keamanan & Konsultasi Bisnis Terpercaya",
  lead: "Kenali kondisi usaha dan tentukan langkah berikutnya bersama konsultan bisnis CIC.",
  items: [
    {
      icon: Users,
      title: "Konsultasi Awal",
      detail: "Diskusikan kondisi dan kebutuhan usaha bersama konsultan CIC.",
    },
    {
      icon: FileSearch,
      title: "Initial Business Check",
      detail: "Pemeriksaan awal kondisi usaha, dari SDM hingga operasional.",
    },
    {
      icon: ClipboardCheck,
      title: "Pre-Assessment",
      detail: "Penilaian awal untuk menentukan prioritas pendampingan.",
    },
  ],
};
