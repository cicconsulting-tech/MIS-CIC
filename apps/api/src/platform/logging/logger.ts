import type { ErrorCode } from "@cic/contracts";
import type { ErrorCategory } from "./error-category";

type Level = "info" | "warn" | "error";
/** Hanya ini yang boleh dicatat. Menambah kunci berarti memastikan isinya tidak pernah sensitif. */
type LogDetails = {
  requestId?: string;
  method?: string;
  /** Pola route, misalnya `/api/v1/clients/:id`. Jangan alamat aslinya. */
  route?: string;
  status?: number;
  durationMs?: number;
  code?: ErrorCode;
  category?: ErrorCategory;
};

/**
 * Satu baris JSON per kejadian. Jangan mencatat token, cookie, isi body, query
 * string, pesan error, email, nomor WA, nama klien, atau nominal.
 */
export function log(level: Level, event: string, details: LogDetails = {}): void {
  console[level](JSON.stringify({ level, event, ...details }));
}
