/** Syarat SQL untuk layanan yang bisa diajukan member. `pr` adalah tabel `programs`. */
export const REQUESTABLE_PROGRAM = "pr.is_requestable = 1 AND pr.is_active = 1";
