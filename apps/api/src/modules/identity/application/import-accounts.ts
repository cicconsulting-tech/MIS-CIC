import type {
  MemberImportKey,
  MemberImportRequest,
  MemberImportResult,
  MemberImportRow,
  Realm,
  UserImportKey,
  UserImportRequest,
  UserImportResult,
  UserImportRow,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";
import {
  type CheckedImportRow,
  createImportRows,
  type ImportStore,
} from "../../../kernel/import-rows";
import { normalizeEmail } from "../domain/email";
import type { NewManualMember } from "./members";

export type NewImportedUser = {
  id: string;
  name: string;
  email: string;
  roleIds: string[];
  at: number;
};
export interface AccountImportStore<Entry> extends ImportStore<Entry> {
  /** Jenis akun yang sudah memakai setiap email. Yang belum dipakai tidak ada di sini. */
  findRealms(emails: readonly string[]): Promise<ReadonlyMap<string, Realm>>;
}
type Dependencies<Entry> = {
  store: AccountImportStore<Entry>;
  newId: () => string;
  now: () => number;
};

/**
 * Akun yang sudah ada tidak pernah diubah, ditautkan, atau diberi peran. Email di jenis akun lain
 * dijawab tanpa menyebut jenisnya.
 */
function createAccountImport<Row extends { email: string }, Entry, Key extends string>(
  { store, now }: Dependencies<Entry>,
  realm: Realm,
  entryOf: (row: Row) => Entry,
) {
  const emailField = "email" as Key;
  return createImportRows<Row, Entry, Key>({
    store,
    now,
    check: async (rows) => {
      const emails = rows.map(({ email }) => normalizeEmail(email));
      const realms = await store.findRealms(emails);
      const earlier = new Set<string>();
      return rows.map((row, index): CheckedImportRow<Entry, Key> => {
        const email = emails[index] ?? "";
        const used = realms.get(email);
        const failed = (message: string): CheckedImportRow<Entry, Key> => ({
          result: { status: "failed", code: null, issues: [{ field: emailField, message }] },
          entry: null,
          inUse: used !== undefined,
        });
        if (earlier.has(email)) return failed("Email berulang di dalam berkas.");
        earlier.add(email);
        if (used === realm)
          return {
            result: { status: "exists", code: null, issues: [] },
            entry: null,
            inUse: true,
          };
        if (used) return failed("Email ini sudah dipakai akun lain.");
        return {
          result: { status: "ready", code: null, issues: [] },
          entry: entryOf(row),
          inUse: false,
        };
      });
    },
  });
}

/** Sama dengan Tambah Member: nonaktif sampai pemiliknya sendiri menyetujui lewat Google. */
export function createImportMembers(deps: Dependencies<NewManualMember>) {
  const importRows = createAccountImport<MemberImportRow, NewManualMember, MemberImportKey>(
    deps,
    "member",
    (row) => ({ ...row, id: deps.newId(), userId: deps.newId(), at: deps.now() }),
  );
  return async (actor: Actor, request: MemberImportRequest): Promise<MemberImportResult[]> => {
    if (actor.permissions.get("members.manage") !== "all")
      throw new ForbiddenError("Anda tidak punya izin mengelola member.");
    return importRows(actor, request);
  };
}

/** Akun Tim Pusat yang nonaktif. Super Admin mengaktifkannya satu per satu di menu Pengguna. */
export function createImportUsers(deps: Dependencies<NewImportedUser>) {
  const importRows = createAccountImport<UserImportRow, NewImportedUser, UserImportKey>(
    deps,
    "internal",
    ({ name, email, roles }) => ({
      id: deps.newId(),
      name,
      email,
      roleIds: roles.map((role) => `role-${role}`),
      at: deps.now(),
    }),
  );
  return async (actor: Actor, request: UserImportRequest): Promise<UserImportResult[]> => {
    if (actor.permissions.get("users.manage") !== "all")
      throw new ForbiddenError("Anda tidak punya izin mengelola pengguna.");
    return importRows(actor, request);
  };
}
