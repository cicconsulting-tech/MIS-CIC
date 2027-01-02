import { describe, expect, it } from "vitest";
import { type Recommendation, recommend } from "./recommend";
import { type Availability, type Candidate, type Need, scoreCandidate } from "./score";

const online: Need = {
  mode: "online",
  requestedExpertise: 2,
  hasPreferredTimes: true,
  hasSector: true,
  hasCity: true,
};
const inPerson: Need = { ...online, mode: "in_person" };

const candidate = (code: string, changes: Partial<Candidate> = {}): Candidate => ({
  consultantId: `id-${code}`,
  code,
  isAssignable: true,
  availability: "preferred",
  matchedExpertise: 2,
  matchesSector: true,
  livesInCity: true,
  servesProvince: true,
  activeSessions: 0,
  lastSessionAt: null,
  ...changes,
});

// Tiga konsultan di contoh rancangan bagian 6.
const A = candidate("A", { activeSessions: 1, livesInCity: false });
const B = candidate("B", { matchedExpertise: 1 });
const C = candidate("C", { availability: "other", matchesSector: false, activeSessions: 3 });

const ranking = (result: Recommendation) =>
  [...result.recommended, ...result.others].map((c) => [c.consultantId.slice(3), c.score]);
const points = (need: Need, c: Candidate) =>
  scoreCandidate(need, c).criteria.map((x) => [x.key, x.points, x.max]);
const order = (list: readonly { consultantId: string }[]) =>
  list.map((c) => c.consultantId.slice(3));

describe("contoh di rancangan", () => {
  it("online", () => {
    expect(ranking(recommend(online, [C, B, A]))).toEqual([
      ["A", 98],
      ["B", 78],
      ["C", 62],
    ]);
    expect(points(online, B)).toEqual([
      ["expertise", 22.5, 45],
      ["schedule", 25, 25],
      ["sector", 20, 20],
      ["workload", 10, 10],
    ]);
    expect(points(online, C).map(([, value]) => value)).toEqual([45, 12.5, 0, 4]);
  });

  it("online tanpa bidang usaha klien: pembaginya 80 dan C naik", () => {
    expect(ranking(recommend({ ...online, hasSector: false }, [A, B, C]))).toEqual([
      ["A", 98],
      ["C", 77],
      ["B", 72],
    ]);
  });

  it("tatap muka", () => {
    expect(ranking(recommend(inPerson, [C, B, A]))).toEqual([
      ["A", 93],
      ["B", 80],
      ["C", 69],
    ]);
    expect(points(inPerson, A)).toEqual([
      ["expertise", 40, 40],
      ["schedule", 20, 20],
      ["sector", 15, 15],
      ["region", 10, 15],
      ["workload", 8, 10],
    ]);
  });
});

describe("normalisasi", () => {
  const flags = [true, false];
  const needs = (["online", "in_person"] as const).flatMap((mode) =>
    flags.flatMap((hasPreferredTimes) =>
      flags.flatMap((hasSector) =>
        flags.map((hasCity) => ({
          mode,
          requestedExpertise: 2,
          hasPreferredTimes,
          hasSector,
          hasCity,
        })),
      ),
    ),
  );

  it.each(needs)("yang sempurna tetap 100 dan yang kosong 0: %o", (need) => {
    const empty = candidate("Z", {
      availability: "outside_schedule",
      matchedExpertise: 0,
      matchesSector: false,
      livesInCity: false,
      servesProvince: false,
      activeSessions: 5,
    });
    expect(scoreCandidate(need, candidate("A")).score).toBe(100);
    expect(scoreCandidate(need, empty)).toMatchObject({ score: 0, total: 0 });
  });

  it("menyebut kriteria yang tidak dinilai dan tidak memasukkannya ke rincian", () => {
    const need = { ...inPerson, hasPreferredTimes: false, hasSector: false, hasCity: false };
    const result = recommend(need, [A]);
    expect(result.skippedCriteria).toEqual([
      { key: "schedule", text: "Klien belum memilih waktu, jadi jadwal tidak dinilai." },
      { key: "sector", text: "Bidang usaha klien belum diisi, jadi tidak dinilai." },
      { key: "region", text: "Kota klien belum diisi, jadi wilayah tidak dinilai." },
    ]);
    expect(result.recommended[0]?.criteria.map((c) => c.key)).toEqual(["expertise", "workload"]);
    expect(recommend(inPerson, [A]).skippedCriteria).toEqual([]);
  });

  it("data konsultan yang kosong bernilai 0, bukan dikeluarkan", () => {
    const noSector = candidate("A", { matchesSector: false });
    expect(scoreCandidate(online, noSector).score).toBe(80);
  });

  it("tanpa pilihan waktu, shift mana pun sama nilainya", () => {
    const need = { ...online, hasPreferredTimes: false };
    const other = candidate("A", { availability: "other" });
    expect(scoreCandidate(need, other)).toEqual(scoreCandidate(need, candidate("A")));
  });

  it("online tidak pernah menilai atau menyebut wilayah", () => {
    const far = candidate("A", { livesInCity: false, servesProvince: false });
    const result = recommend({ ...online, hasCity: false }, [far]);
    expect(result.recommended).toMatchObject([{ rank: 1, score: 100 }]);
    expect(result.recommended[0]?.criteria.some((c) => c.key === "region")).toBe(false);
    expect(result.skippedCriteria).toEqual([]);
  });
});

describe("nilai per kriteria", () => {
  const one = (need: Need, key: string, changes: Partial<Candidate>) =>
    scoreCandidate(need, candidate("A", changes)).criteria.find((c) => c.key === key);

  it.each([
    [0, 10],
    [1, 8],
    [4, 2],
    [5, 0],
    [9, 0],
  ])("beban %i sesi bernilai %i", (activeSessions, value) => {
    expect(one(online, "workload", { activeSessions })).toEqual({
      key: "workload",
      points: value,
      max: 10,
      text: `${activeSessions} sesi aktif dalam 30 hari ke depan`,
    });
  });

  it.each<[Availability, number, string]>([
    ["preferred", 25, "Ada waktu kosong di shift pilihan klien"],
    ["other", 12.5, "Waktu kosong hanya di shift lain"],
    ["outside_schedule", 0, "Tidak ada waktu kosong di jadwal mingguannya"],
  ])("jadwal %s", (availability, value, text) => {
    expect(one(online, "schedule", { availability })).toMatchObject({ points: value, text });
  });

  it.each([
    [true, true, 15, "Berdomisili di kota klien"],
    [true, false, 15, "Berdomisili di kota klien"],
    [false, true, 10, "Melayani provinsi klien"],
    [false, false, 0, "Tidak melayani provinsi klien"],
  ])("wilayah: domisili %s, melayani %s", (livesInCity, servesProvince, value, text) => {
    const changes = { livesInCity, servesProvince };
    expect(one(inPerson, "region", changes)).toMatchObject({ points: value, text });
  });

  it.each([
    [true, 20, "Bidang usaha klien termasuk keahliannya"],
    [false, 0, "Bidang usaha klien tidak tercatat di keahliannya"],
  ])("bidang usaha cocok: %s", (matchesSector, value, text) => {
    expect(one(online, "sector", { matchesSector })).toMatchObject({ points: value, text });
  });

  it("spesialisasi dibulatkan ke perseratus terdekat", () => {
    const need = { ...inPerson, requestedExpertise: 3 };
    expect(one(need, "expertise", { matchedExpertise: 1 })).toMatchObject({
      points: 13.33,
      text: "1 dari 3 spesialisasi cocok",
    });
    expect(one(need, "expertise", { matchedExpertise: 2 })?.points).toBe(26.67);
  });
});

describe("syarat", () => {
  it.each<[string, Partial<Candidate>]>([
    ["not_assignable", { isAssignable: false }],
    ["not_assignable", { isAssignable: false, availability: "on_leave" }],
    ["on_leave", { availability: "on_leave" }],
    ["closed_date", { availability: "closed_date" }],
    ["booked", { availability: "booked" }],
  ])("syarat wajib %s tidak pernah menjadi pilihan: %o", (blocker, changes) => {
    const result = recommend(online, [candidate("A", changes)]);
    expect(result).toMatchObject({
      recommended: [],
      others: [],
      manualOnly: [],
      scheduleNotFilled: [],
      excluded: [{ consultantId: "id-A", blocker }],
    });
  });

  it("syarat bawaan hanya menyisakan pilihan manual, lengkap dengan skor dan alasannya", () => {
    const result = recommend(inPerson, [
      candidate("A", { matchedExpertise: 0 }),
      candidate("B", { servesProvince: false }),
      candidate("C", { availability: "outside_schedule" }),
      candidate("D", {
        matchedExpertise: 0,
        servesProvince: false,
        availability: "outside_schedule",
      }),
      candidate("E", { matchedExpertise: 1, matchesSector: false, activeSessions: 5 }),
    ]);
    // E tetap satu-satunya rekomendasi walau skornya di bawah calon manual.
    expect(ranking(result)).toEqual([["E", 55]]);
    expect(result.manualOnly.map((c) => [c.consultantId, c.score, c.unmet])).toEqual([
      ["id-B", 100, ["province_not_served"]],
      ["id-C", 80, ["outside_schedule"]],
      ["id-A", 60, ["no_expertise"]],
      ["id-D", 40, ["no_expertise", "province_not_served", "outside_schedule"]],
    ]);
  });

  it("jadwal yang belum diisi: tanpa skor, diurutkan tanpa memakai skor", () => {
    const result = recommend(online, [
      candidate("A", { availability: "not_filled", activeSessions: 2 }),
      candidate("B", { availability: "not_filled", matchedExpertise: 0 }),
    ]);
    expect(result.scheduleNotFilled).toEqual([
      { consultantId: "id-B", unmet: ["no_expertise"] },
      { consultantId: "id-A", unmet: [] },
    ]);
    expect(result.recommended).toEqual([]);
  });
});

describe("urutan", () => {
  const tied = [
    // Kelimanya bernilai sama: beban 5 ke atas sama-sama 0.
    candidate("K-02", { activeSessions: 5, lastSessionAt: null }),
    candidate("K-10", { activeSessions: 5, lastSessionAt: null }),
    candidate("K-03", { activeSessions: 5, lastSessionAt: 0 }),
    candidate("K-01", { activeSessions: 5, lastSessionAt: 2_000 }),
    candidate("K-00", { activeSessions: 6, lastSessionAt: null }),
  ];

  it("seri: beban, sesi terakhir, lalu kode", () => {
    const result = recommend(online, [...tied].reverse());
    expect(new Set(ranking(result).map(([, score]) => score))).toEqual(new Set([90]));
    expect(order(result.recommended)).toEqual(["K-02", "K-10", "K-03"]);
    expect(order(result.others)).toEqual(["K-01", "K-00"]);
    expect([...result.recommended, ...result.others].map((c) => c.rank)).toEqual([1, 2, 3, 4, 5]);
  });

  it("skor tampil yang sama tetap diurutkan menurut poin", () => {
    // 98,33 dan 98: keduanya tampil 98, dan yang poinnya lebih besar kalah bila memakai kode.
    const need = { ...inPerson, requestedExpertise: 24, hasCity: false };
    const more = candidate("Z", { matchedExpertise: 23, activeSessions: 0 });
    const less = candidate("A", { matchedExpertise: 24, activeSessions: 1 });
    expect(ranking(recommend(need, [less, more]))).toEqual([
      ["Z", 98],
      ["A", 98],
    ]);
  });

  it("urutan masukan tidak berpengaruh dan masukannya tidak diubah", () => {
    const states: Availability[] = [
      "preferred",
      "other",
      "outside_schedule",
      "not_filled",
      "on_leave",
    ];
    const all = Array.from({ length: 60 }, (_, i) =>
      Object.freeze(
        candidate(`K-${String(i).padStart(3, "0")}`, {
          availability: states[i % 5] as Availability,
          matchedExpertise: i % 3,
          matchesSector: i % 2 === 0,
          livesInCity: i % 4 === 0,
          servesProvince: i % 7 !== 0,
          activeSessions: i % 6,
          lastSessionAt: i % 3 === 0 ? null : (i % 4) * 1_000,
        }),
      ),
    );
    const expected = recommend(inPerson, all);
    // Pengacak berbenih tetap, supaya kegagalan bisa diulang.
    let seed = 7;
    const random = () => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed;
    };
    for (let round = 0; round < 50; round++) {
      const keyed = all.map((c) => ({ c, key: random() }));
      const shuffled = Object.freeze(keyed.sort((a, b) => a.key - b.key).map(({ c }) => c));
      expect(recommend(inPerson, shuffled)).toEqual(expected);
    }
    const { recommended, others, manualOnly, scheduleNotFilled, excluded } = expected;
    const groups = [recommended, others, manualOnly, scheduleNotFilled, excluded];
    expect(groups.every((group) => group.length > 0)).toBe(true);
    expect(order(groups.flat()).sort()).toEqual(all.map((c) => c.code));
  });
});

describe("masukan", () => {
  it("tanpa calon menghasilkan daftar kosong", () => {
    expect(recommend(online, [])).toEqual({
      algorithm: "v1",
      recommended: [],
      others: [],
      manualOnly: [],
      scheduleNotFilled: [],
      excluded: [],
      skippedCriteria: [],
    });
  });

  it.each([0, -1, 1.5, Number.NaN])("spesialisasi yang diminta %d ditolak", (value) => {
    expect(() => recommend({ ...online, requestedExpertise: value }, [])).toThrow(RangeError);
  });

  it.each<Partial<Candidate>>([
    { matchedExpertise: 3 },
    { matchedExpertise: -1 },
    { matchedExpertise: 0.5 },
    { activeSessions: -1 },
    { activeSessions: Number.NaN },
    { lastSessionAt: Number.NaN },
  ])("fakta yang mustahil ditolak: %o", (changes) => {
    expect(() => recommend(online, [candidate("A", changes)])).toThrow(RangeError);
  });

  it("konsultan atau kode yang berulang ditolak", () => {
    expect(() => recommend(online, [A, { ...B, consultantId: A.consultantId }])).toThrow("unique");
    expect(() => recommend(online, [A, { ...B, code: A.code }])).toThrow("unique");
  });
});
