import { dashboardSummaryResponseSchema } from "@cic/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import { PRIVATE_DATA, useAuthorizationKey, usePrivateRead } from "@/session/private-data";

/**
 * Ringkasan Beranda. Tidak dimuat ulang berkala: membacanya menghitung semua klien. Dibaca sekali
 * saat dibuka, dan saat jendela difokus lagi sesudah satu menit.
 */
export function useDashboardSummary() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    staleTime: 60_000,
    queryKey: ["dashboard", "summary", authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, () =>
        apiGet("/dashboard/summary", dashboardSummaryResponseSchema, { signal }),
      ),
    select: (response) => response.data,
    enabled: authorization !== null,
  });
}
