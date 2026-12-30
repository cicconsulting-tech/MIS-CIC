import type {
  ConsultantImportKey,
  ConsultantImportRequest,
  ConsultantImportResult,
  ConsultantImportRow,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { createImportRows, type ImportStore } from "../../../kernel/import-rows";
import { normalizeEmail } from "../../identity/public";
import { assertManagesAll, assertWritesPrivate } from "./access";
import { checkImportRow, type ImportReferences } from "./import-check";
import type { AccountChoice, ConsultantDraft } from "./ports";

export type ImportEntry = {
  draft: ConsultantDraft;
  account: Extract<AccountChoice, { kind: "new" }>["account"];
};

export interface ConsultantImportStore extends ImportStore<ImportEntry> {
  /** Semua yang dibutuhkan untuk memeriksa satu potongan, dalam satu batch. */
  loadImportReferences(rows: readonly ConsultantImportRow[]): Promise<ImportReferences>;
}

type Dependencies = { store: ConsultantImportStore; newId: () => string; now: () => number };

/** Satu potongan impor konsultan. Setiap baris menjadi akun nonaktif, peran, dan profilnya. */
export function createImportConsultants({ store, newId, now }: Dependencies) {
  const importRows = createImportRows<ConsultantImportRow, ImportEntry, ConsultantImportKey>({
    store,
    now,
    check: async (rows) => {
      const references = await store.loadImportReferences(rows);
      const earlier = new Set<string>();
      return rows.map((row) => {
        const email = normalizeEmail(row.email);
        const { result, draft } = checkImportRow(row, email, references, earlier);
        const { name, phoneE164 } = row;
        return {
          result,
          entry: draft && {
            draft: { ...draft, id: newId() },
            account: { id: newId(), name, email: row.email, phoneE164 },
          },
          inUse: references.accounts.has(email) || references.phones.has(phoneE164),
        };
      });
    },
  });
  return async (
    actor: Actor,
    request: ConsultantImportRequest,
  ): Promise<ConsultantImportResult[]> => {
    assertManagesAll(actor);
    assertWritesPrivate(actor);
    return importRows(actor, request);
  };
}
