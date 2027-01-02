import type { ClientDetail, FollowUpChannel, RequestProgramKey } from "@cic/contracts";
import type { StatusTone } from "@/components/atoms/Badge";

type Groups = ClientDetail["groups"];
type Status = NonNullable<Groups["origin"]>["status"];
type Qualification = NonNullable<Groups["system"]>["qualification"];

export const statusLabels: Record<Status, { label: string; tone: StatusTone }> = {
  prospect: { label: "Calon Klien", tone: "info" },
  client: { label: "Klien", tone: "info" },
  active: { label: "Klien Aktif", tone: "success" },
  completed: { label: "Klien Selesai", tone: "neutral" },
  lost: { label: "Tidak Lanjut", tone: "neutral" },
};

export const channelLabels: Record<FollowUpChannel, string> = {
  whatsapp: "WhatsApp",
  phone: "Telepon",
  video: "Rapat video",
  in_person: "Tatap muka",
  email: "Email",
};

export const qualificationLabels: Record<Qualification, string> = {
  needs_data: "Perlu data",
  qualified: "Layak",
  not_qualified: "Belum layak",
};

/** Untuk saringan. Nama di baris tabel datang dari database. */
export const programLabels: Record<RequestProgramKey, string> = {
  initial_consultation: "Konsultasi Awal",
  ibc: "Initial Business Check",
  pre_assessment: "Pre-Assessment",
};
