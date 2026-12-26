import type { DashboardClients, DashboardConsultants, DashboardSummary } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";

/** Setiap modul memeriksa izinnya sendiri dan menjawab undefined bila tidak boleh dilihat. */
type Dependencies = {
  summarizeClients: (actor: Actor) => Promise<DashboardClients | undefined>;
  summarizeConsultants: (actor: Actor) => Promise<DashboardConsultants | undefined>;
  today: () => string;
};

/** Ringkasan Beranda Pusat. Konsultan dan cakupan selain `all` ditolak, bukan diberi angka nol. */
export function createGetDashboardSummary({
  summarizeClients,
  summarizeConsultants,
  today,
}: Dependencies) {
  return async (actor: Actor): Promise<DashboardSummary> => {
    const [clients, consultants] = await Promise.all([
      summarizeClients(actor),
      summarizeConsultants(actor),
    ]);
    if (!clients && !consultants)
      throw new ForbiddenError("Anda tidak punya izin melihat ringkasan ini.");
    return { today: today(), ...(clients && { clients }), ...(consultants && { consultants }) };
  };
}
