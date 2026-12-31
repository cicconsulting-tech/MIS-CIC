import type { HealthResponse } from "./health";

type Environment = HealthResponse["data"]["environment"];
export type BulkOperation = "import" | "export";
export type BulkOpening = Readonly<Record<BulkOperation, readonly Environment[]>>;

/**
 * Lingkungan tempat operasi massal terbuka. Impor dan ekspor diatur terpisah: membuka yang satu tidak
 * pernah membuka yang lain. Menambah lingkungan butuh persetujuan pemilik proyek. Impor dibuka di
 * production untuk peluncuran operasional; ekspor tetap tertutup di development dan production selama
 * INC-01 terbuka.
 */
export const BULK_OPEN_IN: BulkOpening = {
  import: ["local", "development", "production"],
  export: ["local"],
};

/** Lingkungan yang tidak dikenal dianggap tertutup. Dipakai server dan layar. */
export const isBulkOpen = (
  operation: BulkOperation,
  environment: string | undefined,
  openIn: BulkOpening = BULK_OPEN_IN,
): boolean => openIn[operation].some((name) => name === environment);
