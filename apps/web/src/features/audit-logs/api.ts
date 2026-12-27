import { auditLogPageSchema } from "@cic/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import { PRIVATE_DATA, useAuthorizationKey, usePrivateRead } from "@/session/private-data";

const LOGS = ["audit-logs"];

/** Tanpa pembaruan otomatis: riwayat dimuat saat halaman, filter, atau posisi berubah. */
export function useAuditLogs(query: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    // Berisi nama orang: dibuang saat pengguna atau izinnya berganti.
    ...PRIVATE_DATA,
    staleTime: 30_000,
    queryKey: [...LOGS, authorization, query],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/admin/audit-logs?${query}`, auditLogPageSchema, { headers, signal }),
      ),
    // Halaman sebelumnya tetap tampil selagi memuat, kecuali milik akun atau izin lain.
    placeholderData: (previous, last) =>
      last?.queryKey[LOGS.length] === authorization ? previous : undefined,
    enabled: authorization !== null,
  });
}
