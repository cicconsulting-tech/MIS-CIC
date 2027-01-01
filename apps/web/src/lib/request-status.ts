import type { RequestStatus } from "@cic/contracts";

/** Nama dan warna status pengajuan, sama di portal member dan di dashboard. */
export const requestStatuses = {
  submitted: { label: "Terkirim", tone: "info" },
  in_review: { label: "Dalam peninjauan", tone: "attention" },
  scheduled: { label: "Terjadwal", tone: "info" },
  closed: { label: "Selesai", tone: "success" },
  cancelled: { label: "Dibatalkan", tone: "neutral" },
} as const satisfies Record<RequestStatus, { label: string; tone: string }>;
