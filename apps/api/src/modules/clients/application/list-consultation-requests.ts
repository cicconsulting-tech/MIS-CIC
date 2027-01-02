import type { ConsultationRequestPage, ConsultationRequestSearch } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";
import { assertReadsList } from "../domain/fields";
import type { ConsultationRequestListReader } from "./request-ports";

/**
 * Daftar pengajuan untuk Tim Pusat, tanpa jawabannya. Izinnya sendiri dan tidak pernah diturunkan
 * dari izin klien. `clients.read` tetap wajib, karena setiap baris memuat ringkasan kliennya.
 * Izin membaca jawaban dan mengubah status menunggu Q-63.
 */
export function createSearchConsultationRequests(deps: { list: ConsultationRequestListReader }) {
  return async (
    actor: Actor,
    search: ConsultationRequestSearch,
  ): Promise<ConsultationRequestPage> => {
    if (actor.permissions.get("consultation-requests.read") !== "all")
      throw new ForbiddenError("Anda tidak punya izin melihat daftar pengajuan.");
    assertReadsList(actor);
    return deps.list.search(search);
  };
}
