import {
  type CreateConsultationRequest,
  currentConsultationForm,
  type OwnRequests,
  ownRequestsResponseSchema,
  requestSavedResponseSchema,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSend } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const path = "/portal/requests";

export function availableConsultationForm(data: OwnRequests | undefined) {
  const form = currentConsultationForm();
  return data && data.programs.length > 0 && form && data.formVersion === form.version
    ? form
    : undefined;
}

export function useMemberRequests(enabled = true) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [path, authorization],
    enabled: enabled && authorization !== null,
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) => apiGet(path, ownRequestsResponseSchema, { headers, signal })),
    select: (response) => response.data,
  });
}

export function useSubmitMemberRequest() {
  const client = useQueryClient();
  const authorization = useAuthorizationKey();
  return useGuardedWrite({
    send: (input: CreateConsultationRequest, headers) =>
      apiSend("POST", path, input, requestSavedResponseSchema, headers),
    onSuccess: () => client.invalidateQueries({ queryKey: [path, authorization], exact: true }),
  });
}
