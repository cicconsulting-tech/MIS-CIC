import {
  type AddProjectMember,
  assignedProjectPageSchema,
  type ChangeProjectLead,
  type ChangeProjectStatus,
  type CreateProject,
  centralProjectPageSchema,
  consultantFilterOptionsResponseSchema,
  createProjectResponseSchema,
  delegatedClientResponseSchema,
  type ProjectClientOptions,
  type ProjectMemberOptionsQuery,
  projectDetailResponseSchema,
  projectFormOptionsResponseSchema,
  projectMemberOptionsResponseSchema,
  projectVersionResponseSchema,
  type SetDelegation,
  type UpdateProject,
} from "@cic/contracts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import type { Choice } from "@/components/atoms/Select";
import { apiGet, apiSend } from "@/lib/api-client";
import {
  PRIVATE_DATA,
  useAuthorizationKey,
  useGuardedWrite,
  usePrivateRead,
} from "@/session/private-data";
import { clientReasons, consultantReasons } from "./labels";

/** Pilihan formulir. `notReady` tidak bisa dipilih; hanya menjelaskan sebabnya. */
export type PickerOptions<Option extends Choice = Choice> = {
  choices: Option[];
  notReady: { key: string; label: string; reason: string; href: string }[];
};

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

/** Data klien paling lama tampil selama ini, dihitung sejak diterima. */
export const CLIENT_DATA_MS = 5 * 60_000;

/**
 * Data klien yang didelegasikan. Setiap pembacaan diperiksa server dan dicatat, jadi dimuat hanya
 * sesudah diminta. `PRIVATE_DATA` dan `usePrivateRead` membuangnya dari cache saat bagian ini
 * ditutup, akunnya berganti, atau server menolak aksesnya.
 *
 * Sesudah `CLIENT_DATA_MS` datanya dibuang dan `onExpire` wajib menutup bagiannya. Batasnya tidak
 * bergeser oleh kegiatan pengguna, juga tidak oleh pemeriksaan ulang saat tabnya dibuka lagi.
 */
export function useDelegatedClient(projectId: string, onExpire: () => void) {
  const queries = useQueryClient();
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  const client = useQuery({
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

  const expire = useEffectEvent(onExpire);
  // Bukan `dataUpdatedAt`: nilainya maju setiap pemeriksaan ulang.
  const hasData = client.data !== undefined;
  useEffect(() => {
    if (!hasData) return;
    const queryKey = [...PROJECTS, "client", authorization, projectId];
    const receivedAt = queries.getQueryState(queryKey)?.dataUpdatedAt ?? Date.now();
    const close = () => {
      // Dibuang lebih dulu, supaya kembalinya tab tidak memintanya lagi ke server.
      queries.removeQueries({ queryKey, exact: true });
      expire();
    };
    // Timer bisa tertahan selagi tabnya di belakang atau komputernya tidur.
    const check = () => {
      if (Date.now() >= receivedAt + CLIENT_DATA_MS) close();
    };
    const timer = setTimeout(close, Math.max(0, receivedAt + CLIENT_DATA_MS - Date.now()));
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [hasData, authorization, projectId, queries]);
  return client;
}

export type ClientChoice = Choice & { code: string };
type ClientOption = ProjectClientOptions["clients"][number];
const clientLabel = ({ businessName, code, hasMember }: ClientOption) =>
  `${businessName} (${code})${hasMember ? " · Member" : ""}`;

/** Klien Layak yang masih berjalan, dan yang belum beserta sebabnya. */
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
    select: ({ data }): PickerOptions<ClientChoice> => ({
      choices: data.clients.map((client) => ({
        value: client.id,
        label: clientLabel(client),
        code: client.code,
      })),
      notReady: data.notReady.map(({ reason, ...client }) => ({
        key: client.id,
        label: clientLabel(client),
        reason: clientReasons[reason],
        href: `/app/klien/${client.id}`,
      })),
    }),
    enabled: authorization !== null,
  });
}

/** Expertise aktif, dari daftar yang sama dengan saringan Database Konsultan. */
export function useExpertises() {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...PROJECTS, "expertises", authorization],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet("/consultants/filter-options", consultantFilterOptionsResponseSchema, {
          headers,
          signal,
        }),
      ),
    select: ({ data }) =>
      data.flatMap(({ id, set, label }) => (set === "expertise" ? [{ value: id, label }] : [])),
    enabled: authorization !== null,
  });
}

type CandidateSearch = Pick<ProjectMemberOptionsQuery, "role" | "q"> &
  Partial<Pick<ProjectMemberOptionsQuery, "expertise" | "province">>;

/** Yang boleh dipilih untuk peran itu sekarang. */
export function useProjectCandidates({ role, q, expertise = "", province = "" }: CandidateSearch) {
  const authorization = useAuthorizationKey();
  const read = usePrivateRead();
  return useQuery({
    ...PRIVATE_DATA,
    queryKey: [...PROJECTS, "candidates", authorization, role, q, expertise, province],
    queryFn: ({ queryKey, signal }) =>
      read(queryKey, (headers) =>
        apiGet(
          `/projects/member-options?${new URLSearchParams({
            role,
            q,
            ...(expertise && { expertise }),
            ...(province && { province }),
          })}`,
          projectMemberOptionsResponseSchema,
          { headers, signal },
        ),
      ),
    select: ({ data, notReady }): PickerOptions => ({
      choices: data.map(({ userId, name, origin }) => ({
        value: userId,
        label: `${name} (${origin === "central" ? "Pusat" : "Daerah"})`,
      })),
      notReady: notReady.map(({ consultantId, name, reason }) => ({
        key: consultantId,
        label: name,
        reason: consultantReasons[reason],
        href: `/app/konsultan/${consultantId}`,
      })),
    }),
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
