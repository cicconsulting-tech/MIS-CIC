import { dashboardSummaryResponseSchema } from "@cic/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGet } from "@/lib/api-client";
import { PRIVATE_DATA, useAuthorizationKey, usePrivateRead } from "@/session/private-data";

/**
 * Ringkasan Beranda. Tidak dimuat ulang berkala: membacanya menghitung semua klien. Dibaca sekali
 * saat dibuka, dan saat jendela difokus lagi sesudah satu menit.
 *
 * Permintaannya menyebut pengguna yang membuka layar: bila yang masuk sudah berganti di tab lain,
 * server menolaknya, jadi agenda orang itu tidak pernah tampil di bawah nama pengguna sebelumnya.
 */
export function useDashboardSummary() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    staleTime: 60_000,
    queryKey: ["dashboard", "summary", authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (actorHeaders) =>
        apiGet("/dashboard/summary", dashboardSummaryResponseSchema, {
          headers: actorHeaders(),
          signal,
        }),
      ),
    select: (response) => response.data,
    enabled: authorization !== null,
  });
}
