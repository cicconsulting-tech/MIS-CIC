import type { MemberDoorFailure, Realm } from "@cic/contracts";
import type { Actor, SessionActor } from "../../../kernel/actor";
import { StaleVersionError } from "../../../kernel/app-error";
import { isGoogleAuthoritative, normalizeEmail } from "../domain/email";
import { isSessionAlive, needsTouch, SESSION_MAX_MS } from "../domain/session";
import type { GoogleProfile, LoginAccount, LoginDenial, SessionRepository } from "./ports";
import { hashToken, randomToken } from "./tokens";

type Dependencies = { userAgent?: string | null; sessions: SessionRepository; now: () => number };

export type LoginResult = { ok: true; token: string } | { ok: false; reason: MemberDoorFailure };

function denialReason(
  account: LoginAccount | null,
  { sub, email, hostedDomain }: GoogleProfile,
  door: Realm,
): LoginDenial | null {
  if (!account) return door === "member" ? "pendaftaran-ditutup" : "belum-terdaftar";
  // Sebelum keadaan akunnya diperiksa: pemilik email yang tidak dijamin tidak boleh mengetahuinya.
  if (account.googleSub !== sub && !isGoogleAuthoritative(email, hostedDomain))
    return "email-tidak-dijamin";
  if (account.realm !== door) return "salah-pintu";
  if (account.status !== "active") return "akun-nonaktif";
  if (account.googleSub && account.googleSub !== sub) return "akun-google-berbeda";
  return null;
}

async function startSession(
  { sessions, now, userAgent = null }: Dependencies,
  userId: string,
  realm: Realm,
  sub: string | null,
) {
  const token = randomToken();
  const at = now();
  await sessions.start(
    {
      userAgent,
      idHash: await hashToken(token),
      userId,
      realm,
      now: at,
      expiresAt: at + SESSION_MAX_MS,
    },
    sub,
  );
  return token;
}

export function createLoginWithGoogle(deps: Dependencies) {
  return async (profile: GoogleProfile, door: Realm = "internal"): Promise<LoginResult> => {
    const read = () => deps.sessions.findAccount(profile.sub, normalizeEmail(profile.email));
    const deny = async (
      denied: LoginDenial,
      account: LoginAccount | null,
    ): Promise<LoginResult> => {
      if (denied !== "pendaftaran-ditutup") {
        await deps.sessions.recordDenied(denied, account?.id ?? null, deps.now());
      }
      // Gunakan jawaban akun tak dikenal dari pintu yang sama, tanpa mengubah audit.
      const unknown = door === "member" ? "pendaftaran-ditutup" : "belum-terdaftar";
      return { ok: false, reason: denied === "email-tidak-dijamin" ? unknown : denied };
    };

    const account = await read();
    const reason = denialReason(account, profile, door);
    if (reason || !account) return deny(reason ?? "belum-terdaftar", account);
    try {
      return { ok: true, token: await startSession(deps, account.id, account.realm, profile.sub) };
    } catch (error) {
      if (!(error instanceof StaleVersionError)) throw error;
      // Didahului login lain, atau akunnya baru dinonaktifkan. Tautan yang sudah ada tetap berlaku.
      const latest = await read();
      return deny(denialReason(latest, profile, door) ?? "gangguan", latest);
    }
  };
}

/** Hanya untuk komputer lokal. Pemanggilnya wajib memeriksa lingkungan lebih dulu. */
export function createLoginAsLocalUser(deps: Dependencies) {
  return (userId: string, realm: Realm = "internal"): Promise<string> =>
    startSession(deps, userId, realm, null);
}

export function createResolveSession({ sessions, now }: Dependencies) {
  return async (token: string): Promise<SessionActor | null> => {
    const idHash = await hashToken(token);
    const session = await sessions.find(idHash);
    const at = now();
    if (!session || !isSessionAlive(session, at, session.actor.realm)) return null;
    if (needsTouch(session, at)) await sessions.touch(idHash, at);
    return session.actor;
  };
}

export function createLogout({ sessions, now }: Dependencies) {
  return async (token: string): Promise<void> => sessions.revoke(await hashToken(token), now());
}

export function createLogoutEverywhere({ sessions, now }: Dependencies) {
  return (actor: Actor): Promise<void> => sessions.revokeAll(actor.userId, now());
}
