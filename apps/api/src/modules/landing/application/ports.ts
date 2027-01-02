import type { Actor } from "../../../kernel/actor";

/** Baris `landing` di `app_settings`, milik master-data. Isinya diperiksa di sini, bukan di sana. */
export interface LandingStore {
  readValue(): Promise<unknown>;
  read(): Promise<{
    value: unknown;
    version: number;
    updatedAt: number;
    updatedByName: string | null;
  }>;
  /** Melempar `StaleVersionError` bila versinya sudah berubah. */
  update(
    change: {
      value: unknown;
      version: number;
      at: number;
      audit: { action: string; metadata: Record<string, unknown> };
    },
    actor: Actor,
  ): Promise<void>;
}
