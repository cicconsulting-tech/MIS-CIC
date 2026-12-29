import type {
  DelegableGroup,
  Page,
  ProjectDetail,
  ProjectListQuery,
  ProjectMemberOptionsQuery,
  ProjectPage,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import type { ProjectRole, ProjectStatus, ProjectType, Viewer } from "../domain/project";

export type Candidate = { userId: string; role: ProjectRole };
export type Seat = Candidate & { id: string };

export interface ProjectReader {
  list(query: ProjectListQuery, viewer: Viewer): Promise<ProjectPage>;
  /** Null bila tidak ada, atau di luar cakupan. Rincian pengelola dan delegasi hanya bila diminta. */
  find(
    id: string,
    viewer: Viewer,
    sees: { manages: boolean; delegates: boolean; at: number },
  ): Promise<ProjectDetail | null>;
  listReadyClients(q: string): Promise<{ id: string; code: string; businessName: string }[]>;
  listCandidates(query: ProjectMemberOptionsQuery): Promise<CandidateOption[]>;
}
export type CandidateOption = { userId: string; name: string; origin: "central" | "regional" };
export type { Page };

export type NewProject = {
  id: string;
  type: ProjectType;
  clientId: string;
  name: string;
  startsOn: string | null;
  targetEndsOn: string | null;
  requestId: string;
  /** Tahun WIB, bagian dari kode dan ruang nomor urutnya. */
  year: string;
  members: Seat[];
  createdAt: number;
};
export type SavedProject = { id: string; code: string };

/** Keadaan yang diperiksa sebelum mengubah. `members` hanya yang masih aktif. */
export type ProjectState = {
  id: string;
  version: number;
  status: ProjectStatus;
  name: string;
  startsOn: string | null;
  targetEndsOn: string | null;
  members: Seat[];
};
/** Proyek pada versi yang dibaca pengirim; penyimpanannya batal bila sudah berubah. */
export type Target = { id: string; version: number; at: number };
export type ProjectFields = Pick<ProjectState, "name" | "startsOn" | "targetEndsOn">;

export interface ProjectWriter {
  findByRequest(userId: string, requestId: string): Promise<SavedProject | null>;
  isReadyForAssessment(clientId: string): Promise<boolean>;
  /** Calon yang tidak memenuhi syarat perannya. */
  findIneligible(candidates: readonly Candidate[]): Promise<Candidate[]>;
  /** Benar bila akun, peran, dan profil konsultannya masih sah, walau sedang tidak bersedia. */
  canStayAsConsultant(userId: string): Promise<boolean>;
  findState(id: string): Promise<ProjectState | null>;
  create(project: NewProject, actor: Actor): Promise<SavedProject>;
  update(
    target: Target,
    fields: ProjectFields,
    changed: readonly string[],
    actor: Actor,
  ): Promise<void>;
  changeStatus(
    target: Target,
    change: { from: ProjectStatus; to: ProjectStatus; reason: string | null; closes: boolean },
    actor: Actor,
  ): Promise<void>;
  addMember(target: Target, seat: Seat, actor: Actor): Promise<void>;
  removeMember(target: Target, seat: Seat, actor: Actor): Promise<void>;
  replaceLead(target: Target, change: LeadChange, actor: Actor): Promise<void>;
}
export type LeadChange = {
  previous: Seat;
  next: Seat;
  /** Keanggotaan ketua baru sebelumnya, bila sudah menjadi anggota. */
  promoted: Seat | null;
  /** Keanggotaan baru ketua lama, bila tetap di proyek. */
  stays: Seat | null;
};

export type DelegationChange = {
  id: string;
  userId: string;
  /** Kelompok yang sedang berlaku; kosong bila belum punya delegasi. */
  before: DelegableGroup[];
  groups: DelegableGroup[];
  reason: string;
};
export interface DelegationStore {
  findContext(
    projectId: string,
    userId: string,
  ): Promise<{
    /** Versi proyek pada saat yang sama dengan isian lainnya. */
    version: number;
    current: DelegableGroup[];
    clientIsClosed: boolean;
    recipientIsValid: boolean;
  }>;
  replace(target: Target, change: DelegationChange, actor: Actor): Promise<void>;
}
