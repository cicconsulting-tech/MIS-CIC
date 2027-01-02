import {
  type LandingHeroText,
  type LandingSettings,
  landingHeroSchema,
  type PublicLanding,
  type UpdateLanding,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError, StaleVersionError } from "../../../kernel/app-error";
import type { LandingStore } from "./ports";

type Dependencies = { store: LandingStore; now: () => number };

function assertManages(actor: Actor): void {
  if (actor.permissions.get("master-data.manage") !== "all")
    throw new ForbiddenError("Anda tidak punya izin mengatur halaman depan.");
}

/** Isi yang belum ada atau tidak lagi sesuai bentuknya dianggap belum diatur. */
function heroOf(value: unknown): LandingHeroText | null {
  const hero = typeof value === "object" && value !== null && "hero" in value ? value.hero : null;
  return landingHeroSchema.safeParse(hero).data ?? null;
}

/** Hanya teks halaman depan: tanpa versi, dan tanpa nama pengubahnya. */
export function createReadPublicLanding({ store }: Pick<Dependencies, "store">) {
  return async (): Promise<PublicLanding> => ({ hero: heroOf(await store.readValue()) });
}

export function createGetLandingSettings({ store }: Pick<Dependencies, "store">) {
  return async (actor: Actor): Promise<LandingSettings> => {
    assertManages(actor);
    const { value, version, updatedAt, updatedByName } = await store.read();
    return {
      hero: heroOf(value),
      version,
      lastChange: updatedByName
        ? { at: new Date(updatedAt).toISOString(), by: updatedByName }
        : null,
    };
  };
}

export function createUpdateLanding({ store, now }: Dependencies) {
  return async (actor: Actor, { hero, version }: UpdateLanding): Promise<LandingSettings> => {
    assertManages(actor);
    const current = await store.read();
    // Kolom yang berubah dihitung dari `current`, jadi versinya harus yang dilihat pengguna.
    if (current.version !== version) throw new StaleVersionError();
    const before = heroOf(current.value);
    const fields = (Object.keys(hero) as (keyof LandingHeroText)[]).filter(
      (field) => before?.[field] !== hero[field],
    );
    const at = now();
    await store.update(
      { value: { hero }, version, at, audit: { action: "landing.updated", metadata: { fields } } },
      actor,
    );
    return {
      hero,
      version: version + 1,
      lastChange: { at: new Date(at).toISOString(), by: actor.name },
    };
  };
}
