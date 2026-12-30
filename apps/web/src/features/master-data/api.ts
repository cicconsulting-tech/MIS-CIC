import {
  type CreateOption,
  type MoveOption,
  type Option,
  type OptionImportRow,
  optionImportResponseSchema,
  optionPageSchema,
  optionResponseSchema,
  type UpdateOption,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSend } from "@/lib/api-client";
import { type ImportChunk, sendChunkWith } from "@/lib/import/import-chunk";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const OPTIONS = ["options"];

export function useOptions(query: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    meta: PRIVATE_DATA.meta,
    queryKey: [...OPTIONS, authorization, query],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/admin/options?${query}`, optionPageSchema, { headers, signal }),
      ),
    // Halaman sebelumnya tetap tampil selagi memuat, kecuali milik akun atau izin lain.
    placeholderData: (previous, last) =>
      last?.queryKey[OPTIONS.length] === authorization ? previous : undefined,
    enabled: authorization !== null,
  });
}

/** Daftarnya dimuat ulang juga saat gagal, supaya versi terbaru langsung terlihat. */
function useOptionWrite<Input>(
  send: (input: Input, headers: Record<string, string>) => Promise<{ data: Option }>,
) {
  const client = useQueryClient();
  return useGuardedWrite({
    send,
    onSettled: () => void client.invalidateQueries({ queryKey: OPTIONS }),
  });
}

export const useCreateOption = () =>
  useOptionWrite((input: CreateOption, headers) =>
    apiSend("POST", "/admin/options", input, optionResponseSchema, headers),
  );

export const useUpdateOption = () =>
  useOptionWrite(({ id, ...input }: UpdateOption & { id: string }, headers) =>
    apiSend("PATCH", `/admin/options/${id}`, input, optionResponseSchema, headers),
  );

export const useMoveOption = () =>
  useOptionWrite(({ id, ...input }: MoveOption & { id: string }, headers) =>
    apiSend("POST", `/admin/options/${id}/move`, input, optionResponseSchema, headers),
  );

export function useImportOptions() {
  const client = useQueryClient();
  const { mutateAsync, isCurrent } = useGuardedWrite({
    send: async ({ dryRun, take }: ImportChunk<OptionImportRow>, headers) => {
      try {
        const { data } = await apiSend(
          "POST",
          "/admin/options/import",
          { dryRun, rows: take() },
          optionImportResponseSchema,
          headers,
        );
        return data;
      } finally {
        // Juga sesudah gagal: jawabannya bisa hilang di jalan padahal datanya tersimpan.
        if (!dryRun) {
          void client.invalidateQueries({ queryKey: OPTIONS });
        }
      }
    },
  });
  return { isCurrent, send: sendChunkWith(mutateAsync) };
}
