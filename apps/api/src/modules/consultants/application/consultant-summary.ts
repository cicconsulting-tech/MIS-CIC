import type { DashboardConsultants } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { readsAll } from "./access";
import type { ConsultantSummaryReader } from "./ports";

type Dependencies = { summary: ConsultantSummaryReader };

/** Ringkasan untuk Beranda. Undefined bagi yang tidak boleh melihat Database Konsultan. */
export function createSummarizeConsultants({ summary }: Dependencies) {
  return async (actor: Actor): Promise<DashboardConsultants | undefined> =>
    readsAll(actor) ? summary.count() : undefined;
}
