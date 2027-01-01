import type { ConsultationRequestPage, ConsultationRequestSearch } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";
import { assertReadsList } from "../domain/fields";
import type { ConsultationRequestListReader } from "./request-ports";

/**
 * Daftar pengajuan untuk Tim Pusat, tanpa jawabannya. Butuh hak atas daftar klien **dan** identitas
 * pemilik, karena pengajuan menunjukkan apa yang diminta pemilik lewat akunnya. Tidak memakai izin
 * baru; izin membaca jawaban dan mengubah status menunggu Q-63.
 */
export function createSearchConsultationRequests(deps: { list: ConsultationRequestListReader }) {
  return async (
    actor: Actor,
    search: ConsultationRequestSearch,
  ): Promise<ConsultationRequestPage> => {
    if (!assertReadsList(actor).includes("identity"))
      throw new ForbiddenError("Anda tidak punya izin melihat daftar pengajuan.");
    return deps.list.search(search);
  };
}
