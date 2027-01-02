import type { MemberDirectoryPage, MemberDirectorySearch } from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import { ForbiddenError } from "../../../kernel/app-error";
import { readableGroups, readsList } from "../domain/fields";

/** Yang boleh dibaca pengguna ini. Setiap bagian memakai izin asalnya (Q-83). */
export type DirectoryScope = {
  seesContact: boolean;
  seesClients: boolean;
  seesOwner: boolean;
};
export interface MemberDirectoryReader {
  /** Kolom dan pencarian di luar `scope` tidak pernah disentuh kuerinya. */
  search(search: MemberDirectorySearch, scope: DirectoryScope): Promise<MemberDirectoryPage>;
}

export function createSearchMemberDirectory({ directory }: { directory: MemberDirectoryReader }) {
  return async (actor: Actor, search: MemberDirectorySearch): Promise<MemberDirectoryPage> => {
    if (actor.permissions.get("members.read") !== "all")
      throw new ForbiddenError("Anda tidak punya izin melihat member.");
    const seesContact = actor.permissions.get("members.contact.read") === "all";
    // Urutan ini memberi tahu siapa yang baru mendaftar.
    if (search.sort !== "name:asc" && !seesContact)
      throw new ForbiddenError("Anda tidak punya izin mengurutkan member menurut waktu daftar.");
    const seesClients = readsList(actor);
    // Hasil saringannya saja sudah memberi tahu siapa yang punya data klien.
    if (!seesClients && (search.kind !== "all" || search.stage || search.archive !== "active"))
      throw new ForbiddenError("Anda tidak punya izin menyaring menurut data klien.");
    const seesOwner = readableGroups(actor).includes("identity");
    return directory.search(search, { seesContact, seesClients, seesOwner });
  };
}
