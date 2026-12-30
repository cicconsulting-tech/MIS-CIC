import type {
  ClientImportKey,
  ClientImportRequest,
  ClientImportResult,
  ClientImportRow,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";
import { createImportRows, type ImportStore } from "../../../kernel/import-rows";
import { type ClientDetails, startClient } from "../domain/client";
import { assertWritable } from "../domain/fields";
import { type ClientImportReferences, checkClientImportRow } from "./client-import-check";
import type { NewClient } from "./ports";

export type ClientImportEntry = NewClient & {
  filled: string[];
  /** Klien dengan nomor WA yang sama sebelum baris ini, termasuk baris sebelumnya di potongan. */
  samePhoneBefore: number;
};

export interface ClientImportStore extends ImportStore<ClientImportEntry> {
  /** Semua yang dibutuhkan untuk memeriksa satu potongan, dalam satu batch. */
  loadImportReferences(rows: readonly ClientImportRow[]): Promise<ClientImportReferences>;
}

type Dependencies = { store: ClientImportStore; newId: () => string; now: () => number };

const IMPORTED_FIELDS = [
  "businessName",
  "ownerName",
  "ownerPhoneE164",
  "ownerPosition",
  "sectorOptionId",
  "ownershipOptionId",
  "legalFormOptionId",
  "businessAgeOptionId",
  "cityCode",
  "employeeCount",
  "branchCount",
  "intakeSourceId",
] as const satisfies readonly (keyof ClientDetails)[];

/**
 * Belum ada izin impor tersendiri. Mengisi satu klien saja tidak cukup: yang boleh mengimpor adalah
 * yang juga boleh mengekspor, yaitu Super Admin dan Operasional. Marketing dan Manajemen tidak.
 */
export function assertImportsClients(actor: Actor): void {
  assertWritable(actor, IMPORTED_FIELDS);
  if (actor.permissions.get("clients.export") !== "all")
    throw new ForbiddenError("Anda tidak punya izin mengimpor klien.");
}

/** Satu potongan impor klien. Setiap klien mulai di Lead masuk, sama dengan klien dari formulir. */
export function createImportClients({ store, newId, now }: Dependencies) {
  return async (actor: Actor, request: ClientImportRequest): Promise<ClientImportResult[]> => {
    assertImportsClients(actor);
    const importRows = createImportRows<ClientImportRow, ClientImportEntry, ClientImportKey>({
      store,
      now,
      check: async (rows) => {
        const references = await store.loadImportReferences(rows);
        const earlier = new Map<string, Set<string>>();
        const samePhone = new Map<string, number>();
        for (const { phoneE164 } of references.samePhone)
          samePhone.set(phoneE164, (samePhone.get(phoneE164) ?? 0) + 1);
        return rows.map((row) => {
          const { result, details, inUse } = checkClientImportRow(row, references, earlier);
          const samePhoneBefore = samePhone.get(row.ownerPhoneE164) ?? 0;
          if (details) samePhone.set(row.ownerPhoneE164, samePhoneBefore + 1);
          return {
            result,
            inUse,
            entry: details && {
              ...startClient(details, {
                clientId: newId(),
                entryId: newId(),
                createdBy: actor.userId,
                now: now(),
              }),
              filled: IMPORTED_FIELDS.filter((field) => details[field] !== null),
              samePhoneBefore,
            },
          };
        });
      },
    });
    return importRows(actor, request);
  };
}
