import {
  ALGORITHM,
  type Candidate,
  type CriterionKey,
  type Need,
  type Score,
  scoreCandidate,
  skippedCriteria,
} from "./score";

const MAX_RECOMMENDED = 3;

/** Syarat wajib. Tidak bisa dilewati, termasuk dengan pilihan manual. */
export type Blocker = "not_assignable" | "on_leave" | "closed_date" | "booked";
/** Syarat bawaan. Hanya bisa dilewati dengan pilihan manual yang beralasan. */
export type Unmet = "no_expertise" | "province_not_served" | "outside_schedule";

export type Scored = Omit<Score, "total"> & { consultantId: string };
export type Ranked = Scored & { rank: number };

export type Recommendation = {
  algorithm: typeof ALGORITHM;
  /** Paling banyak tiga, terbaik lebih dulu. */
  recommended: Ranked[];
  /** Memenuhi semua syarat, tetapi di luar tiga teratas. */
  others: Ranked[];
  /** Ada syarat bawaan yang tidak terpenuhi, jadi tanpa peringkat. */
  manualOnly: (Scored & { unmet: Unmet[] })[];
  /** Belum mengisi jadwal: tanpa skor, hanya bisa dipilih manual. */
  scheduleNotFilled: { consultantId: string; unmet: Unmet[] }[];
  /** Tidak boleh ditampilkan atau dipilih; untuk alasan penolakan di server. */
  excluded: { consultantId: string; blocker: Blocker }[];
  skippedCriteria: { key: CriterionKey; text: string }[];
};

export function blockerOf(candidate: Candidate): Blocker | null {
  if (!candidate.isAssignable) return "not_assignable";
  const { availability } = candidate;
  return availability === "on_leave" || availability === "closed_date" || availability === "booked"
    ? availability
    : null;
}

function unmetOf(need: Need, candidate: Candidate): Unmet[] {
  const unmet: Unmet[] = [];
  if (candidate.matchedExpertise === 0) unmet.push("no_expertise");
  if (need.mode === "in_person" && !candidate.servesProvince) unmet.push("province_not_served");
  if (candidate.availability === "outside_schedule") unmet.push("outside_schedule");
  return unmet;
}

/** Beban lebih kecil, sesi terakhir paling lama berlalu (belum pernah = dulu), lalu kode. */
function breakTie(a: Candidate, b: Candidate): number {
  if (a.activeSessions !== b.activeSessions) return a.activeSessions - b.activeSessions;
  if (a.lastSessionAt !== b.lastSessionAt) {
    if (a.lastSessionAt === null) return -1;
    if (b.lastSessionAt === null) return 1;
    return a.lastSessionAt - b.lastSessionAt;
  }
  // Bukan localeCompare: hasilnya bisa berbeda antar mesin.
  return a.code < b.code ? -1 : 1;
}

const isCount = (value: number) => Number.isSafeInteger(value) && value >= 0;

/** Masukan yang mustahil adalah kesalahan pemanggil, bukan kesalahan pengguna. */
function assertInput(need: Need, candidates: readonly Candidate[]): void {
  if (!isCount(need.requestedExpertise) || need.requestedExpertise === 0)
    throw new RangeError("requestedExpertise must be a positive integer");
  for (const c of candidates) {
    if (!isCount(c.matchedExpertise) || c.matchedExpertise > need.requestedExpertise)
      throw new RangeError("matchedExpertise must be between 0 and requestedExpertise");
    if (!isCount(c.activeSessions))
      throw new RangeError("activeSessions must be a non-negative integer");
    if (c.lastSessionAt !== null && !Number.isSafeInteger(c.lastSessionAt))
      throw new RangeError("lastSessionAt must be epoch milliseconds or null");
  }
  const count = candidates.length;
  if (
    new Set(candidates.map((c) => c.consultantId)).size !== count ||
    new Set(candidates.map((c) => c.code)).size !== count
  )
    throw new RangeError("candidates must be unique");
}

/** Fungsi murni: masukan yang sama, dalam urutan apa pun, memberi hasil yang sama. */
export function recommend(need: Need, candidates: readonly Candidate[]): Recommendation {
  assertInput(need, candidates);
  const eligible: Ranked[] = [];
  const result: Recommendation = {
    algorithm: ALGORITHM,
    recommended: [],
    others: [],
    manualOnly: [],
    scheduleNotFilled: [],
    excluded: [],
    skippedCriteria: skippedCriteria(need),
  };
  const ordered = candidates
    .map((candidate) => ({ candidate, ...scoreCandidate(need, candidate) }))
    .sort((a, b) => b.total - a.total || breakTie(a.candidate, b.candidate));

  const notFilled: Candidate[] = [];
  for (const { candidate, score, criteria } of ordered) {
    const { consultantId } = candidate;
    const blocker = blockerOf(candidate);
    const unmet = unmetOf(need, candidate);
    if (blocker) result.excluded.push({ consultantId, blocker });
    else if (candidate.availability === "not_filled") notFilled.push(candidate);
    else if (unmet.length) result.manualOnly.push({ consultantId, score, criteria, unmet });
    else eligible.push({ consultantId, rank: eligible.length + 1, score, criteria });
  }
  result.recommended = eligible.slice(0, MAX_RECOMMENDED);
  result.others = eligible.slice(MAX_RECOMMENDED);
  // Tanpa skor, jadi urutannya pun tidak boleh membocorkan skor.
  result.scheduleNotFilled = notFilled.sort(breakTie).map((candidate) => ({
    consultantId: candidate.consultantId,
    unmet: unmetOf(need, candidate),
  }));
  return result;
}
