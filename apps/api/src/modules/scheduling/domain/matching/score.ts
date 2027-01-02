/** Skor kecocokan `v1`, rancangan di docs/06-planning/SPRINT_MATCHING_SCHEDULING.md bagian 6. */
export const ALGORITHM = "v1";

export type Mode = "online" | "in_person";
export type CriterionKey = "expertise" | "schedule" | "sector" | "region" | "workload";

/** Mengubah bobot berarti menaikkan `ALGORITHM`. Wilayah tidak pernah dinilai untuk sesi online. */
const WEIGHTS: Record<Mode, Partial<Record<CriterionKey, number>>> = {
  online: { expertise: 45, schedule: 25, sector: 20, workload: 10 },
  in_person: { expertise: 40, schedule: 20, sector: 15, region: 15, workload: 10 },
};
const ORDER: readonly CriterionKey[] = ["expertise", "schedule", "sector", "region", "workload"];
/** Mulai jumlah sesi ini, nilai beban kerja habis. */
const FULL_LOAD = 5;

/** Yang diketahui tentang kebutuhan klien. `false` berarti kliennya belum mengisi. */
export type Need = Readonly<{
  mode: Mode;
  requestedExpertise: number;
  hasPreferredTimes: boolean;
  hasSector: boolean;
  hasCity: boolean;
}>;

/**
 * Waktu terbaik konsultan di rentang yang diminta.
 * Tiga yang terakhir berarti tidak ada waktu sama sekali, dan mengalahkan `not_filled`.
 */
export type Availability =
  "preferred" | "other" | "outside_schedule" | "not_filled" | "on_leave" | "closed_date" | "booked";

export type Candidate = Readonly<{
  consultantId: string;
  code: string;
  /** Akun aktif, peran Konsultan, profil tidak diarsipkan, dan bersedia. */
  isAssignable: boolean;
  availability: Availability;
  matchedExpertise: number;
  matchesSector: boolean;
  livesInCity: boolean;
  servesProvince: boolean;
  /** Sesi aktif dalam 30 hari ke depan. */
  activeSessions: number;
  /** Epoch ms; `null` bila belum pernah. */
  lastSessionAt: number | null;
}>;

export type Criterion = { key: CriterionKey; points: number; max: number; text: string };
export type Score = {
  score: number;
  /** Jumlah poin dalam perseratus, bilangan bulat. Urutan memakai ini, bukan `score`. */
  total: number;
  criteria: Criterion[];
};
type Rating = { part: number; whole: number; text: string };

const SKIPPED: Partial<Record<CriterionKey, string>> = {
  schedule: "Klien belum memilih waktu, jadi jadwal tidak dinilai.",
  sector: "Bidang usaha klien belum diisi, jadi tidak dinilai.",
  region: "Kota klien belum diisi, jadi wilayah tidak dinilai.",
};

function isKnown(key: CriterionKey, need: Need): boolean {
  if (key === "schedule") return need.hasPreferredTimes;
  if (key === "sector") return need.hasSector;
  if (key === "region") return need.hasCity;
  return true;
}

const criteriaOf = (need: Need) =>
  ORDER.flatMap((key) => {
    const weight = WEIGHTS[need.mode][key];
    return weight === undefined ? [] : [{ key, weight, isCounted: isKnown(key, need) }];
  });

/** Kriteria yang dikeluarkan dari pembagi karena data kliennya tidak ada; sama untuk semua calon. */
export const skippedCriteria = (need: Need): { key: CriterionKey; text: string }[] =>
  criteriaOf(need).flatMap(({ key, isCounted }) => {
    const text = SKIPPED[key];
    return isCounted || !text ? [] : [{ key, text }];
  });

function rateSchedule(availability: Availability): Rating {
  if (availability === "preferred")
    return { part: 1, whole: 1, text: "Ada waktu kosong di shift pilihan klien" };
  if (availability === "other")
    return { part: 1, whole: 2, text: "Waktu kosong hanya di shift lain" };
  return { part: 0, whole: 1, text: "Tidak ada waktu kosong di jadwal mingguannya" };
}

function rateRegion(candidate: Candidate): Rating {
  if (candidate.livesInCity) return { part: 1, whole: 1, text: "Berdomisili di kota klien" };
  if (candidate.servesProvince) return { part: 2, whole: 3, text: "Melayani provinsi klien" };
  return { part: 0, whole: 1, text: "Tidak melayani provinsi klien" };
}

function rate(key: CriterionKey, need: Need, candidate: Candidate): Rating {
  switch (key) {
    case "expertise":
      return {
        part: candidate.matchedExpertise,
        whole: need.requestedExpertise,
        text: `${candidate.matchedExpertise} dari ${need.requestedExpertise} spesialisasi cocok`,
      };
    case "schedule":
      return rateSchedule(candidate.availability);
    case "sector":
      return candidate.matchesSector
        ? { part: 1, whole: 1, text: "Bidang usaha klien termasuk keahliannya" }
        : { part: 0, whole: 1, text: "Bidang usaha klien tidak tercatat di keahliannya" };
    case "region":
      return rateRegion(candidate);
    case "workload":
      return {
        part: Math.max(0, FULL_LOAD - candidate.activeSessions),
        whole: FULL_LOAD,
        text: `${candidate.activeSessions} sesi aktif dalam 30 hari ke depan`,
      };
  }
}

/** Pembulatan setengah ke atas dengan bilangan bulat saja. */
const divide = (part: number, whole: number) => Math.floor((2 * part + whole) / (2 * whole));

export function scoreCandidate(need: Need, candidate: Candidate): Score {
  let total = 0;
  let applicable = 0;
  const criteria: Criterion[] = [];
  for (const { key, weight, isCounted } of criteriaOf(need)) {
    if (!isCounted) continue;
    const { part, whole, text } = rate(key, need, candidate);
    const points = divide(100 * weight * part, whole);
    total += points;
    applicable += weight;
    criteria.push({ key, points: points / 100, max: weight, text });
  }
  return { score: divide(total, applicable), total, criteria };
}
