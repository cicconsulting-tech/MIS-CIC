import { landingSettingsResponseSchema, type UpdateLanding } from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSend } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const KEY = ["landing-settings"];

export function useLandingSettings() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...KEY, authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/admin/landing", landingSettingsResponseSchema, { headers, signal }),
      ),
    select: (response) => response.data,
    enabled: authorization !== null,
  });
}

export function useSaveLanding() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: (input: UpdateLanding, headers) =>
      apiSend("PUT", "/admin/landing", input, landingSettingsResponseSchema, headers),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
}
