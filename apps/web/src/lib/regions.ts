import { cityListResponseSchema, provinceListResponseSchema } from "@cic/contracts";
import { useQuery } from "@tanstack/react-query";
import { apiGetUnbound } from "./api-client";

/** Data wilayah tidak berubah selama aplikasi terbuka. Dipakai semua formulir berlokasi. */
export function useProvinces() {
  return useQuery({
    queryKey: ["provinces"],
    queryFn: ({ signal }) =>
      apiGetUnbound("/regions/provinces", provinceListResponseSchema, { signal }),
    select: (response) => response.data,
    staleTime: Number.POSITIVE_INFINITY,
  });
}

export function useCities(province: string) {
  return useQuery({
    queryKey: ["cities", province],
    queryFn: ({ signal }) =>
      apiGetUnbound(`/regions/cities?province=${province}`, cityListResponseSchema, { signal }),
    select: (response) => response.data,
    staleTime: Number.POSITIVE_INFINITY,
    enabled: province !== "",
  });
}
