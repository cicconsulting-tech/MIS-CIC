/** Syarat dasar untuk pekerjaan baru. Riwayat pekerjaan tetap dapat dibaca. */
export { isActiveConsultant } from "./domain/consultant";
export {
  ASSIGNABLE_CONSULTANT,
  hasExpertise,
  servesProvince,
  UNASSIGNABLE_CONSULTANT,
  UNASSIGNABLE_REASON,
  VALID_CONSULTANT,
} from "./infrastructure/assignable-consultant";
