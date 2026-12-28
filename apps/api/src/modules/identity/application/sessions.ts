import type { MemberDoorFailure, Realm } from "@cic/contracts";
import type { Actor, SessionActor } from "../../../kernel/actor";
import { StaleVersionError } from "../../../kernel/app-error";
import { isGoogleAuthoritative, normalizeEmail } from "../domain/email";
import { isSessionAlive, needsTouch, SESSION_MAX_MS } from "../domain/session";
import type {
  GoogleIdentity,
  GoogleProfile,
  LoginAccount,
  LoginDenial,
  SessionRepository,
} from "./ports";
import { hashToken, randomToken } from "./tokens";

type Dependencies = { userAgent?: string | null; sessions: SessionRepository; now: () => number };

export type LoginResult =
  | { ok: true; token: string }
  | {
      ok: false;
      /** Hanya untuk ditampilkan. Beberapa penolakan sengaja memakai jawaban yang sama. */
      reason: MemberDoorFailure;
      /** Satu-satunya penentu pendaftaran: benar hanya bila tidak ada akun yang cocok. */
      mayRegister: boolean;
    };

/** Alasan yang hanya untuk audit. Di browser, jawabannya sama dengan akun tak dikenal. */
const HIDDEN: ReadonlySet<LoginDenial> = new Set(["email-tidak-dijamin", "identitas-bertabrakan"]);
const isShown = (denied: LoginDenial): denied is MemberDoorFailure => !HIDDEN.has(denied);

type Matches = Awaited<ReturnType<SessionRepository["findAccounts"]>>;

/** ID Google didahulukan karena email akun Google bisa berganti. */
const accountOf = ({ bySub, byEmail }: Matches): LoginAccount | null => bySub ?? byEmail;
const isConflict = ({ bySub, byEmail }: Matches): boolean =>
  bySub !== null && byEmail !== null && bySub.id !== byEmail.id;

function denialReason(
  matches: Matches,
  { sub, email, hostedDomain }: GoogleProfile,
  door: Realm,
): LoginDenial | null {
  // Paling dulu, di pintu mana pun: tidak ada akun yang boleh dipilihkan.
  if (isConflict(matches)) return "identitas-bertabrakan";
  const account = accountOf(matches);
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
  identity: GoogleIdentity | null,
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
    identity,
  );
  return token;
}

export function createLoginWithGoogle(deps: Dependencies) {
  return async (profile: GoogleProfile, door: Realm = "internal"): Promise<LoginResult> => {
    const identity = { sub: profile.sub, emailNormalized: normalizeEmail(profile.email) };
    const read = () => deps.sessions.findAccounts(identity);
    const deny = async (denied: LoginDenial, matches: Matches): Promise<LoginResult> => {
      if (denied !== "pendaftaran-ditutup") {
        const involved = isConflict(matches)
          ? [matches.bySub, matches.byEmail]
          : [accountOf(matches)];
        await deps.sessions.recordDenied(
          denied,
          involved.flatMap((account) => (account ? [account.id] : [])),
          deps.now(),
        );
      }
      // Gunakan jawaban akun tak dikenal dari pintu yang sama, tanpa mengubah audit.
      const unknown = door === "member" ? "pendaftaran-ditutup" : "belum-terdaftar";
      return {
        ok: false,
        reason: isShown(denied) ? denied : unknown,
        mayRegister: door === "member" && accountOf(matches) === null,
      };
    };

    const matches = await read();
    const reason = denialReason(matches, profile, door);
    const account = accountOf(matches);
    if (reason || !account) return deny(reason ?? "belum-terdaftar", matches);
    try {
      return { ok: true, token: await startSession(deps, account.id, account.realm, identity) };
    } catch (error) {
      if (!(error instanceof StaleVersionError)) throw error;
      // Didahului login lain, akunnya baru dinonaktifkan, atau identitasnya baru dipakai akun lain.
      // Tautan yang sudah ada tetap berlaku.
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
