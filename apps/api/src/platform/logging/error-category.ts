export type ErrorCategory =
  | "database-constraint"
  | "database-busy"
  | "database"
  | "login-token"
  | "invalid-data"
  | "timeout"
  | "network"
  | "code"
  | "unknown";

/**
 * Kategori tetap untuk log. Pesan, nama, dan stack aslinya tidak pernah ikut: ketiganya bisa memuat
 * isian pengguna, alamat, atau token. Pencocokannya dari yang paling khusus.
 */
export function errorCategory(error: unknown): ErrorCategory {
  if (!(error instanceof Error)) return "unknown";
  const { name, message } = error;
  if (/constraint failed|SQLITE_CONSTRAINT/i.test(message)) return "database-constraint";
  if (/SQLITE_BUSY|database is locked|D1 DB is overloaded/i.test(message)) return "database-busy";
  if (/^D1_|SQLITE_/.test(message)) return "database";
  if (/^(JOSE|JW[A-Z])/.test(name)) return "login-token";
  if (name === "ZodError" || name === "SyntaxError") return "invalid-data";
  if (name === "TimeoutError" || name === "AbortError") return "timeout";
  if (name === "TypeError" && /fetch|network/i.test(message)) return "network";
  if (/^(TypeError|ReferenceError|RangeError)$/.test(name)) return "code";
  return "unknown";
}
