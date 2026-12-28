import { type DelegableGroup, delegableGroupSchema, type SetDelegation } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import {
  BusinessRuleError,
  NotFoundError,
  StaleVersionError,
  ValidationError,
} from "../../../kernel/app-error";
import { assertDelegates } from "../domain/project";
import { createChange } from "./change-project";
import type { DelegationStore, ProjectWriter, Target } from "./ports";

type Dependencies = {
  projects: ProjectWriter;
  delegations: DelegationStore;
  newId: () => string;
  now: () => number;
};

const sameGroups = (a: readonly DelegableGroup[], b: readonly DelegableGroup[]) =>
  a.length === b.length && a.every((group) => b.includes(group));

/** Menetapkan seluruh kelompok data klien yang boleh dibuka satu anggota. Kosong berarti mencabut. */
export function createSetDelegation({ projects, delegations, newId, now }: Dependencies) {
  const change = createChange({ projects, now }, assertDelegates);
  return async (
    actor: Actor,
    projectId: string,
    memberId: string,
    { version, groups: wanted, reason }: SetDelegation,
  ): Promise<{ version: number }> =>
    change(actor, projectId, version, async ({ members }, target) => {
      const seat = members.find(({ id }) => id === memberId);
      if (!seat) throw new NotFoundError("Anggota ini tidak ditemukan.");
      if (seat.role === "qa")
        throw new BusinessRuleError(
          "Hak QA atas data klien berasal dari perannya, jadi tidak didelegasikan.",
        );
      // Urutannya tetap, supaya catatan sebelum dan sesudahnya mudah dibandingkan.
      const groups = delegableGroupSchema.options.filter((group) => wanted.includes(group));
      const { userId } = seat;
      const before = await check(delegations, target, userId, groups);
      try {
        await delegations.replace(target, { id: newId(), userId, before, groups, reason }, actor);
      } catch (error) {
        // Keadaannya berubah sesudah diperiksa: pemeriksaan ulang menyebut alasan yang tepat.
        if (error instanceof StaleVersionError) await check(delegations, target, userId, groups);
        throw error;
      }
    });
}

/** Mengembalikan kelompok yang sekarang berlaku. */
async function check(
  delegations: DelegationStore,
  { id, version }: Target,
  userId: string,
  groups: readonly DelegableGroup[],
): Promise<DelegableGroup[]> {
  const context = await delegations.findContext(id, userId);
  // Didahului perubahan lain, mungkin yang sama persis: 409, bukan "tidak ada yang berubah".
  if (context.version !== version) throw new StaleVersionError();
  if (sameGroups(context.current, groups))
    throw new ValidationError({
      groups: groups.length > 0 ? "Aksesnya sudah seperti ini." : "Orang ini memang tanpa akses.",
    });
  // Mencabut selalu boleh selama proyeknya terbuka.
  if (groups.length === 0) return context.current;
  if (context.clientIsClosed)
    throw new BusinessRuleError("Klien ini tidak lanjut atau terarsip, jadi datanya tertutup.");
  if (!context.recipientIsValid)
    throw new BusinessRuleError("Akun atau peran konsultan orang ini sudah tidak sah.");
  return context.current;
}
