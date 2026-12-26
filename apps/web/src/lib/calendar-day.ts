const day = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "UTC" });
/** Tanggal kalender YYYY-MM-DD. Bukan titik waktu, jadi tidak digeser zona waktu. */
export const formatDay = (date: string) => day.format(new Date(`${date}T00:00:00Z`));
