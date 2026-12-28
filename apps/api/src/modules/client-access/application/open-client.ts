import type { DelegatedClient } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { NotFoundError } from "../../../kernel/app-error";
import type { ClientAccessStore } from "./ports";

type Dependencies = {
  access: ClientAccessStore;
  now: () => number;
  /** Tanggal WIB, YYYY-MM-DD. */
  dateOf: (at: number) => string;
};

/**
 * Satu-satunya jalan konsultan membaca data klien. Proyek yang tidak ada, yang bukan miliknya, dan
 * yang tanpa delegasi dijawab sama.
 */
export function createOpenDelegatedClient({ access, now, dateOf }: Dependencies) {
  return async ({ userId }: Actor, projectId: string): Promise<DelegatedClient> => {
    const at = now();
    // Delegasi bisa diganti di antara pemeriksaan dan pembacaan; yang baru dicoba sekali lagi.
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const found = await access.find(projectId, userId, at);
      if (!found) break;
      const client = await access.open(found, { userId, at, day: dateOf(at) });
      if (client) return client;
    }
    throw new NotFoundError("Belum ada data klien yang dibagikan kepada Anda di proyek ini.");
  };
}
