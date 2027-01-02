import {
  type ChangeRegistrationPolicy,
  changeRegistrationPolicyResponseSchema,
  clientFilterOptionsResponseSchema,
  type FullMember,
  type LimitedMember,
  type ManualMemberInput,
  type MemberDirectoryRow,
  type MemberImportRow,
  memberDirectoryPageSchema,
  memberFilterOptionsResponseSchema,
  memberImportResponseSchema,
  memberVersionResponseSchema,
  type Page,
  registerMemberResponseSchema,
  registrationPolicyResponseSchema,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSearch, apiSend } from "@/lib/api-client";
import { type ImportChunk, sendChunkWith } from "@/lib/import/import-chunk";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const LIST = ["members", "list"];
const POLICY = ["members", "registration-policy"];

/** Satu orang atau usaha. `member` null bila belum punya akun, `client` null bila belum ada datanya. */
export type MemberRow = Pick<MemberDirectoryRow, "client" | "hasSamePhone"> & {
  /** Hanya pengenal baris di layar: pada `limited` server tidak mengirim pengenal member. */
  id: string;
  member: ({ view: "full" } & FullMember) | ({ view: "limited" } & LimitedMember) | null;
};

/** `search` sama bentuknya dengan `memberDirectorySearchSchema`, sebagai teks seperti di alamat. */
export function useMembers(search: Record<string, string>) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...LIST, authorization, search],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiSearch("/member-directory/search", search, memberDirectoryPageSchema, {
          headers,
          signal,
        }),
      ),
    select: (page): Page<MemberRow> => ({
      meta: page.meta,
      data:
        page.view === "full"
          ? page.data.map(({ member, ...row }, index) => ({
              ...row,
              id: member?.id ?? row.client?.id ?? `baris-${index}`,
              member: member && { view: "full", ...member },
            }))
          : page.data.map(({ member, ...row }, index) => ({
              ...row,
              id: row.client?.id ?? `baris-${page.meta.page}-${index}`,
              member: member && { view: "limited", ...member },
            })),
    }),
    // Halaman sebelumnya tetap tampil selagi memuat, kecuali milik akun atau izin lain.
    placeholderData: (previous, last) =>
      last?.queryKey[LIST.length] === authorization ? previous : undefined,
    enabled: authorization !== null,
  });
}

export function useMemberSectors() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    staleTime: 5 * 60_000,
    queryKey: ["members", "filter-options", authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/members/filter-options", memberFilterOptionsResponseSchema, { headers, signal }),
      ),
    select: (response) => response.data.sectors,
    enabled: authorization !== null,
  });
}

/** Hanya untuk yang boleh melihat klien. */
export function useStageOptions(isEnabled: boolean) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    staleTime: 5 * 60_000,
    queryKey: ["members", "stage-options", authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/clients/filter-options", clientFilterOptionsResponseSchema, { headers, signal }),
      ),
    select: (response) => response.data.stages,
    enabled: authorization !== null && isEnabled,
  });
}

export type StatusAction = { id: string; version: number; action: "disable" | "enable" };

export function useChangeMemberStatus() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: ({ id, version, action }: StatusAction, headers) =>
      apiSend(
        "POST",
        `/members/${encodeURIComponent(id)}/${action}`,
        { version },
        memberVersionResponseSchema,
        headers,
      ),
    // Juga sesudah gagal: versinya mungkin sudah berganti, atau jawabannya hilang di jalan.
    onSettled: () => void client.invalidateQueries({ queryKey: LIST }),
  });
}

export function useCreateManualMember() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: (input: ManualMemberInput, headers) =>
      apiSend("POST", "/members", input, registerMemberResponseSchema, headers),
    onSettled: () => void client.invalidateQueries({ queryKey: LIST }),
  });
}

export function useRegistrationPolicy() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...POLICY, authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/members/registration-policy", registrationPolicyResponseSchema, {
          headers,
          signal,
        }),
      ),
    select: (response) => response.data,
    enabled: authorization !== null,
  });
}

export function useChangeRegistrationPolicy() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: (input: ChangeRegistrationPolicy, headers) =>
      apiSend(
        "PUT",
        "/members/registration-policy",
        input,
        changeRegistrationPolicyResponseSchema,
        headers,
      ),
    onSettled: () => void client.invalidateQueries({ queryKey: POLICY }),
  });
}

export function useImportMembers() {
  const client = useQueryClient();
  const { mutateAsync, isCurrent } = useGuardedWrite({
    send: async ({ dryRun, take }: ImportChunk<MemberImportRow>, headers) => {
      try {
        const { data } = await apiSend(
          "POST",
          "/members/import",
          { dryRun, rows: take() },
          memberImportResponseSchema,
          headers,
        );
        return data;
      } finally {
        // Juga sesudah gagal: jawabannya bisa hilang di jalan padahal datanya tersimpan.
        if (!dryRun) {
          void client.invalidateQueries({ queryKey: LIST });
        }
      }
    },
  });
  return { isCurrent, send: sendChunkWith(mutateAsync) };
}
