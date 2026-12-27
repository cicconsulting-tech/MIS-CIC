import type {
  City,
  MemberDoorFailure,
  Province,
  PublicRegistration,
  RegisterMember,
} from "@cic/contracts";
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  RateLimitedError,
  UnauthenticatedError,
} from "../../../kernel/app-error";
import { isGoogleAuthoritative } from "../domain/email";
import { SESSION_MAX_MS } from "../domain/session";
import type { GoogleProfile } from "./ports";
import { hashToken, randomToken } from "./tokens";

export const ONBOARDING_SECONDS = 10 * 60;
const DAY_WIB_MS = 7 * 60 * 60 * 1000;
const dayInWib = (at: number) => new Date(at + DAY_WIB_MS).toISOString().slice(0, 10);

type Consent = { version: string; body: string };
export type RegistrationPolicy = {
  isOpen: boolean;
  consentVersion: string | null;
  version: number;
};
export type Onboarding = {
  hash: string;
  sub: string | null;
  email: string | null;
  expiresAt: number;
  usedAt: number | null;
};
type Submission = {
  proof: Onboarding & { sub: string; email: string };
  policy: RegistrationPolicy;
  fields: RegisterMember;
  at: number;
  userAgent: string | null;
  userId: string;
  memberId: string;
  consentId: string;
  sessionHash: string;
  sessionExpiresAt: number;
};

export interface RegistrationStore {
  policy(): Promise<RegistrationPolicy>;
  issue(
    profile: GoogleProfile,
    hash: string,
    at: number,
    policy: RegistrationPolicy,
  ): Promise<boolean>;
  proof(hash: string): Promise<Onboarding | null>;
  countAttempt(subHash: string, day: string): Promise<boolean>;
  sectors(): Promise<{ id: string; label: string }[]>;
  validateOptions(input: RegisterMember): Promise<void>;
  register(input: Submission): Promise<void>;
}

type Dependencies = {
  store: RegistrationStore;
  regions: {
    listProvinces(): Promise<Province[]>;
    listCities(province: string): Promise<City[]>;
  };
  consents: readonly Consent[];
  verify: ((token: string) => Promise<boolean>) | null;
  approved: boolean;
  now: () => number;
  newId: () => string;
  userAgent: string | null;
};

const formContext = (proof: Onboarding) => hashToken(`cic:registration-form:${proof.hash}`);
const replay = () =>
  new ConflictError("Pendaftaran ini sudah dipakai. Masuk melalui pintu Member.");
const closed = () => new ForbiddenError("Pendaftaran Member sedang ditutup.");

export function createMemberRegistration(deps: Dependencies) {
  const { store, regions, now, verify } = deps;
  const policyOf = async () => {
    if (!deps.approved || !verify || deps.consents.length === 0) return null;
    const policy = await store.policy();
    const consent = deps.consents.find(({ version }) => version === policy.consentVersion);
    return policy.isOpen && consent ? { policy, consent } : null;
  };
  const read = async (token: string | undefined) =>
    token && token.length === 43 ? store.proof(await hashToken(token)) : null;

  return {
    async begin(
      profile: GoogleProfile,
    ): Promise<{ token: string } | { reason: MemberDoorFailure }> {
      const settings = await policyOf();
      if (!settings) return { reason: "pendaftaran-ditutup" };
      if (!isGoogleAuthoritative(profile.email, profile.hostedDomain))
        return { reason: "email-tidak-didukung" };
      const token = randomToken();
      const issued = await store.issue(profile, await hashToken(token), now(), settings.policy);
      return issued ? { token } : { reason: "pendaftaran-ditutup" };
    },

    async form(
      token: string | undefined,
      province?: string,
      expected?: string,
    ): Promise<{ data: PublicRegistration; context?: string }> {
      const settings = await policyOf();
      if (!settings) return { data: { isOpen: false } };
      const proof = await read(token);
      if (!proof?.email || proof.usedAt !== null || proof.expiresAt <= now())
        return { data: { isOpen: true } };
      const context = await formContext(proof);
      if (expected !== undefined && expected !== context)
        throw new ConflictError("Formulir berasal dari sesi pendaftaran lain. Muat ulang halaman.");
      const [sectors, provinces, cities] = await Promise.all([
        store.sectors(),
        regions.listProvinces(),
        province ? regions.listCities(province) : [],
      ]);
      return {
        context,
        data: {
          isOpen: true,
          form: { email: proof.email, consent: settings.consent, sectors, provinces, cities },
        },
      };
    },

    async prepare(token: string | undefined, context: string | undefined) {
      const settings = await policyOf();
      if (!settings || !verify) throw closed();
      const proof = await read(token);
      const at = now();
      if (proof?.usedAt != null) throw replay();
      if (!proof?.sub || !proof.email || proof.expiresAt <= at)
        throw new UnauthenticatedError("Mulai lagi pendaftaran melalui Google.");
      if (!context || context !== (await formContext(proof)))
        throw new ConflictError("Formulir berasal dari sesi pendaftaran lain. Muat ulang halaman.");
      if (!(await store.countAttempt(await hashToken(proof.sub), dayInWib(at))))
        throw new RateLimitedError("Batas percobaan hari ini sudah tercapai. Coba lagi besok.");

      const identity = { ...proof, sub: proof.sub, email: proof.email };
      return async (fields: RegisterMember) => {
        let accepted: boolean;
        try {
          accepted = await verify(fields.turnstileToken);
        } catch {
          throw new ExternalServiceError("Pemeriksaan keamanan tidak tersedia. Coba lagi.");
        }
        if (!accepted) throw new ForbiddenError("Pemeriksaan keamanan tidak berhasil. Coba lagi.");
        if (fields.consentVersion !== settings.consent.version)
          throw new ConflictError("Teks persetujuan sudah berubah. Baca dan setujui kembali.");
        await store.validateOptions(fields);
        const session = randomToken();
        const memberId = deps.newId();
        const savedAt = now();
        await store.register({
          proof: identity,
          policy: settings.policy,
          fields,
          at: savedAt,
          userAgent: deps.userAgent,
          userId: deps.newId(),
          memberId,
          consentId: deps.newId(),
          sessionHash: await hashToken(session),
          sessionExpiresAt: savedAt + SESSION_MAX_MS,
        });
        return { id: memberId, session };
      };
    },
  };
}

export type RegistrationSubmission = Parameters<RegistrationStore["register"]>[0];
export { closed as registrationClosed, replay as registrationReplay };
