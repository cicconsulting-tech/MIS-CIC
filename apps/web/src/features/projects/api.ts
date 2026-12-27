import {
  type AddProjectMember,
  type ChangeProjectLead,
  type ChangeProjectStatus,
  type CreateProject,
  centralProjectPageSchema,
  createProjectResponseSchema,
  type ProjectRole,
  projectDetailResponseSchema,
  projectFormOptionsResponseSchema,
  projectMemberOptionsResponseSchema,
  projectVersionResponseSchema,
  type UpdateProject,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiSend } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";

const PROJECTS = ["projects"];
const LIST = [...PROJECTS, "list"];
const DETAIL = [...PROJECTS, "detail"];

/** Layar Tim Pusat. Jawaban dengan cakupan lain ditolak skemanya. */
export function useProjects(search: Record<string, string>) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...LIST, authorization, search],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/projects?${new URLSearchParams(search)}`, centralProjectPageSchema, {
          headers,
          signal,
        }),
      ),
    // Halaman sebelumnya tetap tampil selagi memuat, kecuali milik akun atau izin lain.
    placeholderData: (previous, last) =>
      last?.queryKey[LIST.length] === authorization ? previous : undefined,
    enabled: authorization !== null,
  });
}

export function useProject(id: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...DETAIL, authorization, id],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/projects/${encodeURIComponent(id)}`, projectDetailResponseSchema, {
          headers,
          signal,
        }),
      ),
    select: (response) => response.data,
    enabled: authorization !== null,
  });
}

/** Klien Layak yang masih berjalan. */
export function useProjectClients(q: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...PROJECTS, "clients", authorization, q],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(
          `/projects/form-options?${new URLSearchParams({ type: "assessment", q })}`,
          projectFormOptionsResponseSchema,
          { headers, signal },
        ),
      ),
    select: ({ data }) =>
      data.clients.map(({ id, code, businessName }) => ({
        value: id,
        label: `${businessName} (${code})`,
      })),
    enabled: authorization !== null,
  });
}

/** Yang boleh dipilih untuk peran itu sekarang. */
export function useProjectCandidates(role: ProjectRole, q: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...PROJECTS, "candidates", authorization, role, q],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(
          `/projects/member-options?${new URLSearchParams({ role, q })}`,
          projectMemberOptionsResponseSchema,
          { headers, signal },
        ),
      ),
    select: ({ data }) =>
      data.map(({ userId, name, origin }) => ({
        value: userId,
        label: `${name} (${origin === "central" ? "Pusat" : "Daerah"})`,
      })),
    enabled: authorization !== null,
  });
}

export function useCreateProject() {
  const client = useQueryClient();
  return useGuardedWrite({
    send: (input: CreateProject, headers) =>
      apiSend("POST", "/projects", input, createProjectResponseSchema, headers),
    // Juga sesudah gagal: jawabannya bisa hilang di jalan padahal proyeknya tersimpan.
    onSettled: () => void client.invalidateQueries({ queryKey: LIST }),
  });
}

export type ProjectChange =
  | { kind: "update"; input: UpdateProject }
  | { kind: "status"; input: ChangeProjectStatus }
  | { kind: "members"; input: AddProjectMember }
  | { kind: "lead"; input: ChangeProjectLead }
  | { kind: "remove"; memberId: string; input: { version: number } };

export function useChangeProject(id: string) {
  const client = useQueryClient();
  const path = `/projects/${encodeURIComponent(id)}`;
  const targetOf = (change: ProjectChange) =>
    change.kind === "remove"
      ? `${path}/members/${encodeURIComponent(change.memberId)}/remove`
      : `${path}/${change.kind}`;
  return useGuardedWrite({
    send: (change: ProjectChange, headers) =>
      change.kind === "update"
        ? apiSend("PATCH", path, change.input, projectVersionResponseSchema, headers)
        : apiSend("POST", targetOf(change), change.input, projectVersionResponseSchema, headers),
    // Rincian ditunggu, supaya tindakan berikutnya sudah memakai versi terbaru.
    onSuccess: () => client.invalidateQueries({ queryKey: DETAIL }),
    onSettled: (error) => {
      void client.invalidateQueries({ queryKey: LIST });
      if (error) void client.invalidateQueries({ queryKey: DETAIL });
    },
  });
}
