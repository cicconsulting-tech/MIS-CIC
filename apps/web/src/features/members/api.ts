import {
  type ChangeRegistrationPolicy,
  changeRegistrationPolicyResponseSchema,
  type FullMember,
  type LimitedMember,
  type ManualMemberInput,
  type MemberImportRow,
  memberFilterOptionsResponseSchema,
  memberImportResponseSchema,
  memberPageSchema,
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

/** `id` pada `limited` hanya nomor baris di layar; server tidak mengirim pengenal apa pun. */
export type MemberRow =
  ({ view: "full" } & FullMember) | ({ view: "limited"; id: string } & LimitedMember);

/** `search` sama bentuknya dengan `memberSearchSchema`, sebagai teks seperti di alamat. */
export function useMembers(search: Record<string, string>) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...LIST, authorization, search],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiSearch("/members/search", search, memberPageSchema, { headers, signal }),
      ),
    select: (page): Page<MemberRow> => ({
      meta: page.meta,
      data:
        page.view === "full"
          ? page.data.map((member) => ({ view: "full", ...member }))
          : page.data.map((member, index) => ({
              view: "limited",
              id: `baris-${page.meta.page}-${index}`,
              ...member,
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
