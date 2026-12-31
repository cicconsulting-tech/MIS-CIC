import type { PublicConsultantsResponse } from "@cic/contracts";
import type { PublicConsultantPage } from "./list-public-consultants";

type Dependencies = {
  list: (page: number) => Promise<PublicConsultantPage>;
  /** Berubah setiap kali data aplikasi berubah. */
  dataVersion: () => Promise<number>;
  cache: {
    read(key: readonly string[]): Promise<string | null>;
    write(key: readonly string[], text: string): Promise<void>;
  };
};

/**
 * JSON siap kirim. Versinya dibaca sebelum isinya: bila data berubah di antaranya, simpanan lama
 * paling buruk berisi data yang lebih baru, tidak pernah sebaliknya.
 */
export function createReadPublicDirectory({ list, dataVersion, cache }: Dependencies) {
  return async (page: number): Promise<string> => {
    const key = [String(await dataVersion()), String(page)];
    const saved = await cache.read(key);
    if (saved !== null) return saved;
    const body: PublicConsultantsResponse = { data: await list(page) };
    const text = JSON.stringify(body);
    await cache.write(key, text);
    return text;
  };
}
