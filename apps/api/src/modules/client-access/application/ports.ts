import type { DelegableGroup, DelegatedClient } from "@cic/contracts";

/** Isi satu delegasi tidak pernah berubah: mengubahnya selalu membuat delegasi baru. */
export type ClientAccess = { delegationId: string; groups: DelegableGroup[] };

export interface ClientAccessStore {
  /** Bawaannya tertutup: null berarti orang ini tidak boleh membuka apa pun dari klien proyek itu. */
  find(projectId: string, userId: string, at: number): Promise<ClientAccess | null>;
  /** Null bila delegasi itu sudah tidak berlaku saat dibaca. */
  open(
    access: ClientAccess,
    opening: { userId: string; at: number; day: string },
  ): Promise<DelegatedClient | null>;
}
