import { DASHBOARD_AGENDA_DAYS, type DashboardAgenda, type DashboardClients } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { readsList } from "../domain/fields";
import { seesFollowUps } from "../domain/follow-ups";
import { isOnBoard } from "../domain/stages";
import { dateInWib, daysAfterInWib, startOfWeek } from "../domain/week";
import type { ClientSummaryReader } from "./ports";

type Dependencies = { summary: ClientSummaryReader; now: () => number };

/** Agenda hanya ada bagi yang boleh melihat catatan klien. */
export type ClientsOverview = { clients: DashboardClients; agenda?: DashboardAgenda };

/** Ringkasan untuk Beranda. Undefined bagi yang tidak boleh melihat daftar klien. */
export function createSummarizeClients({ summary, now }: Dependencies) {
  return async (actor: Actor): Promise<ClientsOverview | undefined> => {
    if (!readsList(actor)) return undefined;
    const at = now();
    const { clients, agenda } = await summary.load({
      newSince: startOfWeek(at),
      today: dateInWib(at),
      until: daysAfterInWib(at, DASHBOARD_AGENDA_DAYS),
      followUpsOf: seesFollowUps(actor) ? actor.userId : null,
    });
    return {
      clients: {
        ...clients,
        stages: clients.stages.map((stage) => ({ ...stage, isOnBoard: isOnBoard(stage.key) })),
      },
      ...(agenda && { agenda }),
    };
  };
}
