import type { DashboardClients } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { readsList } from "../domain/fields";
import { seesFollowUps } from "../domain/follow-ups";
import { isOnBoard } from "../domain/stages";
import { dateInWib, startOfWeek } from "../domain/week";
import type { ClientSummaryReader } from "./ports";

type Dependencies = { summary: ClientSummaryReader; now: () => number };

/** Ringkasan untuk Beranda. Undefined bagi yang tidak boleh melihat daftar klien. */
export function createSummarizeClients({ summary, now }: Dependencies) {
  return async (actor: Actor): Promise<DashboardClients | undefined> => {
    if (!readsList(actor)) return undefined;
    const at = now();
    const { stages, ...figures } = await summary.load({
      newSince: startOfWeek(at),
      today: dateInWib(at),
      followUpsOf: seesFollowUps(actor) ? actor.userId : null,
    });
    return {
      ...figures,
      stages: stages.map((stage) => ({ ...stage, isOnBoard: isOnBoard(stage.key) })),
    };
  };
}
