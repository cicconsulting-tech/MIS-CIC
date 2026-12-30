import type {
  FullMember,
  LimitedMember,
  ManualMemberInput,
  MemberFilterOptions,
  MemberPage,
  MemberSearch,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import {
  BusinessRuleError,
  ForbiddenError,
  NotFoundError,
  StaleVersionError,
} from "../../../kernel/app-error";

export type MemberStatus = "active" | "disabled";
export type NewManualMember = ManualMemberInput & { id: string; userId: string; at: number };
export type StatusChange = {
  memberId: string;
  userId: string;
  to: MemberStatus;
  version: number;
  at: number;
};

export interface MemberDirectory {
  /** Kolom lengkap hanya dibaca lewat `full`; `limited` tidak pernah menyentuhnya. */
  full(search: MemberSearch): Promise<{ data: FullMember[]; total: number }>;
  limited(search: MemberSearch): Promise<{ data: LimitedMember[]; total: number }>;
  filterOptions(): Promise<MemberFilterOptions>;
  findAccount(memberId: string): Promise<{
    userId: string;
    status: MemberStatus;
    version: number;
    /** Belum pernah menyetujui, atau persetujuannya sudah ditarik. */
    lacksConsent: boolean;
  } | null>;
  /** Status, pencabutan semua sesi, dan auditnya tersimpan bersama atau tidak sama sekali. */
  changeStatus(change: StatusChange, actor: Actor): Promise<void>;
  createManual(member: NewManualMember, actor: Actor): Promise<void>;
}

function assertReads(actor: Actor): void {
  if (actor.permissions.get("members.read") !== "all")
    throw new ForbiddenError("Anda tidak punya izin melihat member.");
}

export function createManualMember({
  members,
  now,
  newId,
}: {
  members: Pick<MemberDirectory, "createManual">;
  now: () => number;
  newId: () => string;
}) {
  return async (actor: Actor, input: ManualMemberInput): Promise<{ id: string }> => {
    if (actor.permissions.get("members.manage") !== "all")
      throw new ForbiddenError("Anda tidak punya izin mengelola member.");
    const id = newId();
    await members.createManual({ ...input, id, userId: newId(), at: now() }, actor);
    return { id };
  };
}

export function createSearchMembers({ members }: { members: MemberDirectory }) {
  return async (actor: Actor, search: MemberSearch): Promise<MemberPage> => {
    assertReads(actor);
    const { page, pageSize } = search;
    if (actor.permissions.get("members.contact.read") === "all") {
      const { data, total } = await members.full(search);
      return { view: "full", data, meta: { page, pageSize, total } };
    }
    // Urutan ini memberi tahu siapa yang baru mendaftar.
    if (search.sort !== "name:asc")
      throw new ForbiddenError("Anda tidak punya izin mengurutkan member menurut waktu daftar.");
    const { data, total } = await members.limited(search);
    return { view: "limited", data, meta: { page, pageSize, total } };
  };
}

export function createListMemberFilterOptions({ members }: { members: MemberDirectory }) {
  return async (actor: Actor): Promise<MemberFilterOptions> => {
    assertReads(actor);
    return members.filterOptions();
  };
}

export function createChangeMemberStatus({
  members,
  now,
}: {
  members: MemberDirectory;
  now: () => number;
}) {
  return async (
    actor: Actor,
    memberId: string,
    to: MemberStatus,
    version: number,
  ): Promise<{ id: string; version: number }> => {
    if (actor.permissions.get("members.manage") !== "all")
      throw new ForbiddenError("Anda tidak punya izin mengelola member.");
    const account = await members.findAccount(memberId);
    if (!account) throw new NotFoundError("Member ini tidak ditemukan.");
    if (account.version !== version) throw new StaleVersionError();
    if (to === "active" && account.lacksConsent)
      throw new BusinessRuleError(
        "Member harus memberikan persetujuan pemrosesan data sebelum akunnya aktif.",
      );
    if (account.status === to)
      throw new BusinessRuleError(
        to === "disabled" ? "Member ini sudah nonaktif." : "Member ini sudah aktif.",
      );
    await members.changeStatus({ memberId, userId: account.userId, to, version, at: now() }, actor);
    return { id: memberId, version: version + 1 };
  };
}
