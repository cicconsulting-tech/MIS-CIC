import type {
  DelegableGroup,
  ProjectClientOptions,
  ProjectMemberOptions,
  ProjectRole,
  ProjectStatus,
  ProjectType,
} from "@cic/contracts";
import type { StatusTone } from "@/components/atoms/Badge";
import { ApiError } from "@/lib/api-client";

export const typeLabels: Record<ProjectType, string> = {
  assessment: "Pra-assessment",
  engagement: "Pendampingan",
};
export const statusLabels: Record<ProjectStatus, { label: string; tone: StatusTone }> = {
  preparation: { label: "Persiapan", tone: "neutral" },
  running: { label: "Berjalan", tone: "success" },
  on_hold: { label: "Ditunda", tone: "attention" },
  completed: { label: "Selesai", tone: "info" },
  cancelled: { label: "Dibatalkan", tone: "danger" },
};
/** Pilihan saringan status. */
export const statusChoices = [
  { value: "all", label: "Semua status" },
  ...Object.entries(statusLabels).map(([value, { label }]) => ({ value, label })),
];
export const roleLabels: Record<ProjectRole, string> = {
  lead: "Ketua",
  consultant: "Konsultan",
  qa: "QA",
};
export const originLabels = { central: "Pusat", regional: "Daerah" } as const;

/** Kelompok data klien yang bisa didelegasikan. Keuangan tidak pernah ditawarkan. */
export const groupLabels: Record<DelegableGroup, string> = {
  identity: "Identitas dan kontak pemilik",
  business: "Profil usaha",
  staffing: "SDM",
  operations: "Operasional",
  performance: "Kinerja dan model bisnis",
};

/** Pesan di dialog. Galat satu isian ditulis apa adanya; versi usang dijelaskan langkahnya. */
export function problemOf(error: unknown): string {
  if (!(error instanceof ApiError)) return "Terjadi kesalahan. Coba lagi.";
  if (error.code === "STALE_VERSION")
    return "Proyek ini sudah diubah orang lain. Tutup jendela ini, periksa data terbarunya, lalu ulangi.";
  return Object.values(error.fields)[0] ?? error.message;
}

/** Peran yang bisa ditambahkan ke tim. Ketua dipilih tersendiri. */
export type AddableRole = "consultant" | "qa";
export const memberRoles: { value: AddableRole; label: string }[] = [
  { value: "consultant", label: "Konsultan" },
  { value: "qa", label: "QA" },
];

export const clientReasons: Record<ProjectClientOptions["notReady"][number]["reason"], string> = {
  needs_data: "Kelayakannya belum dinilai. Buka klien, tekan Ubah, lalu isi Kelayakan.",
  not_qualified: "Dinilai belum layak.",
};
export const consultantReasons: Record<ProjectMemberOptions["notReady"][number]["reason"], string> =
  {
    account_disabled: "Akunnya nonaktif. Super Admin mengaktifkannya di menu Pengguna.",
    role_missing: "Akunnya tidak lagi berperan Konsultan.",
    unavailable: "Sedang tidak bersedia.",
  };
