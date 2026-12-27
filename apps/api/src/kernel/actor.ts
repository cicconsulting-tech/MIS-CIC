import type { Permission, Realm, Scope } from "@cic/contracts";

/** Orang yang sedang memakai aplikasi, beserta izin dari semua perannya. */
export type Actor = {
  userId: string;
  name: string;
  /** Nama peran, hanya untuk tampilan. Otorisasi tidak pernah membacanya. */
  roles?: readonly string[];
  /** Cakupan terluas untuk setiap izin yang dimiliki. */
  permissions: ReadonlyMap<Permission, Scope>;
  /**
   * Izin yang diberikan salah satu perannya dengan cakupan `own`, walau peran lain memberi cakupan
   * lebih luas. Hanya untuk tampilan, misalnya menu Profil bagi pengelola yang juga konsultan.
   * Otorisasi selalu memakai `permissions`.
   */
  ownPermissions?: readonly Permission[];
};

export type SessionActor = Actor & { realm: Realm };

const WIDEST_FIRST: readonly Scope[] = ["all", "province", "assigned", "own"];

/** Menggabungkan izin dari beberapa peran. Bila izinnya sama, cakupan terluas yang berlaku. */
export function mergePermissions(
  grants: Iterable<readonly [Permission, Scope]>,
): Map<Permission, Scope> {
  const merged = new Map<Permission, Scope>();
  for (const [permission, scope] of grants) {
    const current = merged.get(permission);
    if (!current || WIDEST_FIRST.indexOf(scope) < WIDEST_FIRST.indexOf(current)) {
      merged.set(permission, scope);
    }
  }
  return merged;
}
