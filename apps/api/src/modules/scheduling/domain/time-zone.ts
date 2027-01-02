const HOUR = 60 * 60 * 1000;
const MINUTE = 60 * 1000;
const DAY = 24 * HOUR;

/** Selisih dari UTC dalam jam. Indonesia tidak memakai waktu musim panas. */
const OFFSET = { WIB: 7, WITA: 8, WIT: 9 } as const;
export type TimeZone = keyof typeof OFFSET;

/** Dua angka pertama kode wilayah Kemendagri. Yang tidak disebut memakai WIB. */
const WITA = new Set(["51", "52", "53", "63", "64", "65", "71", "72", "73", "74", "75", "76"]);
const WIT = new Set(["81", "82", "91", "92", "93", "94", "95", "96"]);

/** Menerima kode provinsi maupun kota. Tanpa kode, zonanya WIB. */
export function timeZoneOf(regionCode: string | null): TimeZone {
  const province = regionCode?.slice(0, 2) ?? "";
  if (WITA.has(province)) return "WITA";
  return WIT.has(province) ? "WIT" : "WIB";
}

/** Hari ISO sebuah tanggal kalender: 1 = Senin sampai 7 = Minggu. */
export const weekdayOf = (date: string): number => new Date(Date.parse(date)).getUTCDay() || 7;

/** Saat mutlak dari tanggal dan menit sejak 00.00 WIB. */
export const wibInstant = (date: string, minute: number): number =>
  Date.parse(date) + minute * MINUTE - OFFSET.WIB * HOUR;

/** Tanggal, hari, dan menit setempat dari sebuah saat mutlak. */
export function localTime(at: number, zone: TimeZone) {
  const local = at + OFFSET[zone] * HOUR;
  const date = new Date(local).toISOString().slice(0, 10);
  return {
    date,
    weekday: weekdayOf(date),
    minute: Math.floor((local - Date.parse(date)) / MINUTE),
  };
}

/** Banyaknya tanggal dari awal sampai akhir, keduanya termasuk, tanpa membuat daftarnya. */
export const countDates = (startsOn: string, endsOn: string): number =>
  (Date.parse(endsOn) - Date.parse(startsOn)) / DAY + 1;

/** Semua tanggal dari awal sampai akhir, keduanya termasuk. */
export function datesBetween(startsOn: string, endsOn: string): string[] {
  const dates: string[] = [];
  for (let at = Date.parse(startsOn); at <= Date.parse(endsOn); at += DAY)
    dates.push(new Date(at).toISOString().slice(0, 10));
  return dates;
}
