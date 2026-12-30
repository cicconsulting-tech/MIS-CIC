import { type BulkOperation, healthResponseSchema, isBulkOpen } from "@cic/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGetUnbound } from "../api-client";

/** Hanya untuk menampilkan tombol. Server menolak sendiri, dan yang belum terbaca dianggap tertutup. */
export function useBulkOperation(operation: BulkOperation): boolean {
  const environment = useQuery({
    queryKey: ["system", "health"],
    queryFn: ({ signal }) =>
      apiGetUnbound("/health", healthResponseSchema, { signal, acceptStatus: [503] }),
    select: (response) => response.data.environment,
  });
  return environment.isSuccess && isBulkOpen(operation, environment.data);
}
