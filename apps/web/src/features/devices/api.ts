import { sessionPageSchema } from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiDelete, apiGet } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";
import { useMe } from "@/session/session";

const DEVICES = ["devices"];

export function useDevices(page: number) {
  const client = useQueryClient();
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  const signIn = useMe().data?.realm === "member" ? "/portal/masuk" : "/app/masuk";
  const sessions = useQuery({
    ...PRIVATE_DATA,
    queryKey: [...DEVICES, authorization, page],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/me/sessions?page=${page}&pageSize=10`, sessionPageSchema, { headers, signal }),
      ),
    enabled: authorization !== null,
  });
  const revoke = useGuardedWrite({
    send: (id: string, headers) => apiDelete(`/me/sessions/${id}`, headers),
    onSettled: () => void client.invalidateQueries({ queryKey: DEVICES }),
  });
  const revokeAll = useGuardedWrite({
    send: (_: undefined, headers) => apiDelete("/me/sessions", headers),
    onSuccess: async () => {
      // Sama seperti Keluar: data akun ini tidak boleh tertinggal di layar atau di memori.
      client.clear();
      window.location.assign(signIn);
    },
    // Jawaban yang hilang belum tentu berarti gagal; daftarnya menunjukkan keadaan sebenarnya.
    onSettled: () => void client.invalidateQueries({ queryKey: DEVICES }),
  });
  return { sessions, revoke, revokeAll };
}
