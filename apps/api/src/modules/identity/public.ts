/** Yang boleh dipakai modul lain dari identity. Tabel identity hanya ditulis lewat fungsi ini. */
export { requireCompleteMemberProfile } from "./application/member-profile";
export { normalizeEmail } from "./domain/email";
export {
  type AccountForLinking,
  accountConflictFields,
  findAccountForLinking,
  linkConsultantAccount,
  type NewAccount,
  newConsultantAccount,
  PENDING_ACTIVATION,
  updateAccountContact,
} from "./infrastructure/account-statements";
export { ACTIVE_CENTRAL_USER } from "./infrastructure/central-user";
export { CONSENTING_MEMBER } from "./infrastructure/consenting-member";
/** Hanya untuk mengikat operasi bertahap ke satu sesi. Jangan disimpan, dicatat, atau dikirim. */
export { readSessionToken } from "./presentation/session-cookie";
