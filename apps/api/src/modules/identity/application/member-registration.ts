import {
  type ChangeRegistrationPolicy,
  type MemberDoorFailure,
  memberEmailSchema,
  memberNameSchema,
  type PublicRegistration,
  type RegisterMember,
  TURNSTILE_ACTIONS,
  type TurnstileAction,
} from "@cic/contracts";
import type { Actor } from "../../../kernel/actor";
import {
  ConflictError,
  ExternalServiceError,
  ForbiddenError,
  RateLimitedError,
  StaleVersionError,
  UnauthenticatedError,
  ValidationError,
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
  googleName: string | null;
  expiresAt: number;
  usedAt: number | null;
};
type Submission = {
  proof: Onboarding & { sub: string; email: string };
  policy: RegistrationPolicy;
  pendingUserId: string | null;
  name: string;
  consentVersion: string;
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
  changePolicy(
    actor: Actor,
    policy: RegistrationPolicy,
    expectedVersion: number,
    at: number,
  ): Promise<void>;
  findPendingUser(email: string): Promise<string | null>;
  issue(
    profile: GoogleProfile,
    hash: string,
    at: number,
    policy: RegistrationPolicy,
    pendingUserId: string | null,
  ): Promise<boolean>;
  proof(hash: string): Promise<Onboarding | null>;
  countAttempt(subHash: string, day: string): Promise<boolean>;
  register(input: Submission): Promise<string>;
}

type Dependencies = {
  store: RegistrationStore;
  consents: readonly Consent[];
  /** Null bila site key atau secret belum lengkap; pendaftaran lalu tertutup. */
  turnstile: {
    siteKey: string;
    verify: (token: string, action: TurnstileAction) => Promise<boolean>;
  } | null;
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
  const { store, now, turnstile } = deps;
  const allowedConsentVersions = () =>
    deps.approved && turnstile ? deps.consents.map(({ version }) => version) : [];
  const assertCanManage = (actor: Actor) => {
    if (actor.permissions.get("registration.manage") !== "all")
      throw new ForbiddenError("Anda tidak punya izin mengelola pendaftaran.");
  };
  const assertPassed = async (token: string, action: TurnstileAction) => {
    const accepted = await turnstile?.verify(token, action).catch(() => {
      throw new ExternalServiceError("Pemeriksaan keamanan tidak tersedia. Coba lagi.");
    });
    if (!accepted) throw new ForbiddenError("Pemeriksaan keamanan tidak berhasil. Coba lagi.");
  };
  const policyOf = async () => {
    if (!deps.approved || !turnstile || deps.consents.length === 0) return null;
    const policy = await store.policy();
    const consent = deps.consents.find(({ version }) => version === policy.consentVersion);
    return policy.isOpen && consent ? { policy, consent, siteKey: turnstile.siteKey } : null;
  };
  /** Mengapa orang ini tidak mendapat bukti pendaftaran, sebelum database ditanya. */
  const blocked = (settings: unknown, profile: GoogleProfile): MemberDoorFailure | null => {
    if (!settings) return "pendaftaran-ditutup";
    return memberEmailSchema.safeParse(profile.email).success &&
      isGoogleAuthoritative(profile.email, profile.hostedDomain)
      ? null
      : "email-tidak-didukung";
  };
  const read = async (token: string | undefined) =>
    token && /^[A-Za-z0-9_-]{43}(?:\.[a-f0-9-]{36})?$/.test(token)
      ? store.proof(await hashToken(token))
      : null;

  return {
    async readPolicy(actor: Actor) {
      assertCanManage(actor);
      return {
        ...(await store.policy()),
        allowedConsentVersions: allowedConsentVersions(),
        turnstileSiteKey: turnstile?.siteKey ?? null,
      };
    },

    async changePolicy(actor: Actor, input: ChangeRegistrationPolicy) {
      assertCanManage(actor);
      const current = await store.policy();
      if (current.version !== input.version) throw new StaleVersionError();
      if (input.isOpen && !allowedConsentVersions().includes(input.consentVersion))
        throw new ForbiddenError(
          "Pendaftaran belum bisa dibuka tanpa persetujuan resmi dan Turnstile.",
        );
      // Challenge sungguhan membuktikan widget dan secret-nya berpasangan di alamat ini.
      if (input.isOpen) await assertPassed(input.turnstileToken, TURNSTILE_ACTIONS.openGate);
      const consentVersion = input.isOpen ? input.consentVersion : current.consentVersion;
      const next = { isOpen: input.isOpen, consentVersion, version: current.version + 1 };
      await store.changePolicy(actor, next, current.version, now());
      return next;
    },

    async begin(
      profile: GoogleProfile,
      intent: "register" | "activate" = "register",
    ): Promise<{ token: string } | { reason: MemberDoorFailure }> {
      const settings = await policyOf();
      const reason = blocked(settings, profile);
      if (reason || !settings) return { reason: reason ?? "pendaftaran-ditutup" };
      const pendingUserId =
        intent === "activate" ? await store.findPendingUser(profile.email) : null;
      if (intent === "activate" && !pendingUserId) return { reason: "akun-nonaktif" };
      // The hash covers the account ID, so the proof cannot be retargeted or used for signup.
      const secret = randomToken();
      const token = pendingUserId ? `${secret}.${pendingUserId}` : secret;
      const { name: googleName, ...identity } = profile;
      const name = memberNameSchema.safeParse(googleName).data;
      const issued = await store.issue(
        { ...identity, ...(name !== undefined && { name }) },
        await hashToken(token),
        now(),
        settings.policy,
        pendingUserId,
      );
      return issued ? { token } : { reason: "pendaftaran-ditutup" };
    },

    /**
     * Jawaban `begin` bagi yang tidak boleh mendaftar, tanpa menulis apa pun. Yang emailnya dijamin
     * mendapat jawaban yang sama dengan bukti yang gagal diterbitkan.
     */
    async refuse(profile: GoogleProfile): Promise<{ reason: MemberDoorFailure }> {
      return { reason: blocked(await policyOf(), profile) ?? "pendaftaran-ditutup" };
    },

    async form(
      token: string | undefined,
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
      return {
        context,
        data: {
          isOpen: true,
          form: {
            email: proof.email,
            googleName: proof.googleName,
            consent: settings.consent,
            turnstileSiteKey: settings.siteKey,
          },
        },
      };
    },

    async prepare(token: string | undefined, context: string | undefined) {
      const settings = await policyOf();
      if (!settings) throw closed();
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
        await assertPassed(fields.turnstileToken, TURNSTILE_ACTIONS.signUp);
        if (fields.consentVersion !== settings.consent.version)
          throw new ConflictError("Teks persetujuan sudah berubah. Baca dan setujui kembali.");
        if (identity.googleName && fields.name !== undefined)
          throw new ValidationError({ name: "Nama sudah diambil dari akun Google." });
        const name = identity.googleName ?? fields.name;
        if (!name) throw new ValidationError({ name: "Isi nama lengkap Anda." });
        const session = randomToken();
        const memberId = deps.newId();
        const savedAt = now();
        const id = await store.register({
          proof: identity,
          policy: settings.policy,
          pendingUserId: token?.split(".")[1] ?? null,
          name,
          consentVersion: fields.consentVersion,
          at: savedAt,
          userAgent: deps.userAgent,
          userId: deps.newId(),
          memberId,
          consentId: deps.newId(),
          sessionHash: await hashToken(session),
          sessionExpiresAt: savedAt + SESSION_MAX_MS,
        });
        return { id, session };
      };
    },
  };
}

export type RegistrationSubmission = Parameters<RegistrationStore["register"]>[0];
export { closed as registrationClosed, replay as registrationReplay };
