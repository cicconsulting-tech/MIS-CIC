import {
  cityListResponseSchema,
  memberProfileResponseSchema,
  provinceListResponseSchema,
  type UpdateMemberProfile,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/components/molecules/Toast";
import { apiGet, apiSend } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const key = ["member-profile"];

export function useMemberProfile() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...key, authorization],
    enabled: authorization !== null,
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/portal/profile", memberProfileResponseSchema, { headers, signal }),
      ),
    select: (response) => response.data,
  });
}

export function useMemberRegions(province: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  const provinces = useQuery({
    queryKey: ["member-provinces", authorization],
    enabled: authorization !== null,
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/regions/provinces", provinceListResponseSchema, { headers, signal }),
      ),
    select: (response) => response.data,
  });
  const cities = useQuery({
    queryKey: ["member-cities", authorization, province],
    enabled: authorization !== null && Boolean(province),
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/regions/cities?${new URLSearchParams({ province })}`, cityListResponseSchema, {
          headers,
          signal,
        }),
      ),
    select: (response) => response.data,
  });
  return { provinces, cities };
}

export function useSaveMemberProfile() {
  const client = useQueryClient();
  const toast = useToast();
  return useGuardedWrite({
    send: (input: UpdateMemberProfile, headers) =>
      apiSend("PATCH", "/portal/profile", input, memberProfileResponseSchema, headers),
    onSuccess: () => {
      toast("Profil berhasil disimpan.");
      return Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ["me"] }),
      ]);
    },
  });
}
