import { type PublicConsultant, publicConsultantsResponseSchema } from "@cic/contracts";
import type { ConsultantDirectory } from "./landing.types";

const PATH = "/api/v1/public/landing/consultants";

async function loadPage(page: number, signal: AbortSignal, transport: typeof fetch) {
  const response = await transport(page === 1 ? PATH : `${PATH}?page=${page}`, {
    method: "GET",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error("Direktori tidak tersedia.");

  const parsed = publicConsultantsResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("Format direktori tidak valid.");
  const { profiles, nextPage } = parsed.data.data;
  if (nextPage !== null && nextPage !== page + 1) throw new Error("Format direktori tidak valid.");
  return { profiles, nextPage };
}

/** Semua halaman dibaca dulu, supaya peta, ranking, saringan, dan kartu menghitung orang yang sama. */
export async function loadPublicDirectory(
  signal: AbortSignal,
  transport: typeof fetch = fetch,
): Promise<ConsultantDirectory> {
  const profiles: PublicConsultant[] = [];
  for (let page: number | null = 1; page !== null; ) {
    const loaded = await loadPage(page, signal, transport);
    profiles.push(...loaded.profiles);
    page = loaded.nextPage;
  }
  if (new Set(profiles.map(({ publicId }) => publicId)).size !== profiles.length)
    throw new Error("Format direktori tidak valid.");

  const people = profiles.map(
    ({ publicId, displayName, province, city, expertise, industries }) => ({
      publicId,
      name: displayName,
      place: city ? [city, province.name].join(", ") : province.name,
      province: { code: province.code, name: province.name },
      expertise: [...new Set(expertise)],
      industries: [...new Set(industries)],
    }),
  );

  return {
    people,
    expertise: [...new Set(people.flatMap((person) => person.expertise))].sort((a, b) =>
      a.localeCompare(b, "id"),
    ),
    note: "Direktori ini memuat profil yang tersedia untuk publik.",
  };
}
