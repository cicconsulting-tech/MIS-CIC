import type { AuditAction, PublicConsultantsResponse } from "@cic/contracts";
import type { PublicConsultantPage } from "./list-public-consultants";

/**
 * Kejadian yang bisa mengubah isi direktori. Login dan pekerjaan lain sengaja tidak ikut: bila ikut,
 * orang luar bisa memaksa pembacaan ulang. Kejadian baru wajib digolongkan di test-nya.
 */
export const DIRECTORY_CHANGES = [
  "consultant.created",
  "consultant.linked",
  "consultant.updated",
  "consultant.archived",
  "consultant.restored",
  "user.updated",
  "master-option.updated",
  "master-option.reordered",
] as const satisfies readonly AuditAction[];

type Dependencies = {
  list: (page: number) => Promise<PublicConsultantPage>;
  /** Berubah setiap kali salah satu `DIRECTORY_CHANGES` terjadi. */
  dataVersion: () => Promise<string>;
  /** `false` bila halaman ini sudah terlalu sering dibaca dari database. */
  mayList: (page: number) => Promise<boolean>;
  pause: (ms: number) => Promise<void>;
  cache: {
    read(key: readonly string[]): Promise<string | null>;
    write(key: readonly string[], text: string): Promise<void>;
  };
};

/** Jeda sebelum melihat lagi apakah permintaan lain sudah menyimpan jawabannya. */
const WAITS_MS = [250, 750];

/**
 * JSON siap kirim, atau `null` bila sedang terlalu ramai. Versinya dibaca sebelum isinya: bila data berubah di antaranya, simpanan lama
 * paling buruk berisi data yang lebih baru, tidak pernah sebaliknya.
 */
export function createReadPublicDirectory({
  list,
  dataVersion,
  mayList,
  pause,
  cache,
}: Dependencies) {
  return async (page: number): Promise<string | null> => {
    const key = [await dataVersion(), String(page)];
    const saved = await cache.read(key);
    if (saved !== null) return saved;
    if (!(await mayList(page))) {
      // Banyak kunjungan datang bersamaan saat simpanannya kosong: cukup beberapa yang ke database.
      for (const wait of WAITS_MS) {
        await pause(wait);
        const ready = await cache.read(key);
        if (ready !== null) return ready;
      }
      return null;
    }
    const body: PublicConsultantsResponse = { data: await list(page) };
    const text = JSON.stringify(body);
    await cache.write(key, text);
    return text;
  };
}
