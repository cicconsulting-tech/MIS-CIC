import {
  type AddProjectMember,
  assignedProjectPageSchema,
  type ChangeProjectLead,
  type ChangeProjectStatus,
  type CreateProject,
  centralProjectPageSchema,
  createProjectResponseSchema,
  delegatedClientResponseSchema,
  type ProjectRole,
  projectDetailResponseSchema,
  projectFormOptionsResponseSchema,
  projectMemberOptionsResponseSchema,
  projectVersionResponseSchema,
  type SetDelegation,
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
const MINE = [...PROJECTS, "mine"];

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

/** Proyek yang diikuti. Jawaban yang membawa data Tim Pusat ditolak skemanya. */
export function useMyProjects(search: Record<string, string>) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...MINE, authorization, search],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/projects?${new URLSearchParams(search)}`, assignedProjectPageSchema, {
          headers,
          signal,
        }),
      ),
    placeholderData: (previous, last) =>
      last?.queryKey[MINE.length] === authorization ? previous : undefined,
    enabled: authorization !== null,
  });
}

/**
 * Data klien yang didelegasikan. Setiap pembacaan diperiksa server dan dicatat, jadi dimuat hanya
 * sesudah diminta. `PRIVATE_DATA` dan `usePrivateRead` membuangnya dari cache saat bagian ini
 * ditutup, akunnya berganti, atau server menolak aksesnya.
 */
export function useDelegatedClient(projectId: string) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...PROJECTS, "client", authorization, projectId],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(`/projects/${encodeURIComponent(projectId)}/client`, delegatedClientResponseSchema, {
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
  | { kind: "remove"; memberId: string; input: { version: number } }
  | { kind: "delegation"; memberId: string; input: SetDelegation };

export function useChangeProject(id: string) {
  const client = useQueryClient();
  const path = `/projects/${encodeURIComponent(id)}`;
  const targetOf = (change: ProjectChange) =>
    "memberId" in change
      ? `${path}/members/${encodeURIComponent(change.memberId)}/${change.kind}`
      : `${path}/${change.kind}`;
  const methods = { update: "PATCH", delegation: "PUT" } as const;
  return useGuardedWrite({
    send: (change: ProjectChange, headers) =>
      apiSend(
        change.kind === "update" || change.kind === "delegation" ? methods[change.kind] : "POST",
        change.kind === "update" ? path : targetOf(change),
        change.input,
        projectVersionResponseSchema,
        headers,
      ),
    // Rincian ditunggu, supaya tindakan berikutnya sudah memakai versi terbaru.
    onSuccess: () => client.invalidateQueries({ queryKey: DETAIL }),
    onSettled: (error) => {
      void client.invalidateQueries({ queryKey: LIST });
      if (error) void client.invalidateQueries({ queryKey: DETAIL });
    },
  });
}
