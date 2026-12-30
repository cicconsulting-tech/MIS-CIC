import { publicConsultantsResponseSchema } from "@cic/contracts";
import { consultantMap } from "./consultant-map";
import type { ConsultantDirectory } from "./landing.types";

export async function loadPublicDirectory(
  signal: AbortSignal,
  transport: typeof fetch = fetch,
): Promise<ConsultantDirectory> {
  const response = await transport("/api/v1/public/landing/consultants", {
    method: "GET",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error("Direktori tidak tersedia.");

  const parsed = publicConsultantsResponseSchema.safeParse(await response.json());
  if (!parsed.success) throw new Error("Format direktori tidak valid.");
  const { profiles } = parsed.data.data;
  if (new Set(profiles.map(({ publicId }) => publicId)).size !== profiles.length)
    throw new Error("Format direktori tidak valid.");

  const people = profiles.map(({ publicId, displayName, province, city, expertise }) => ({
    publicId,
    name: displayName,
    place: city ? [city, province.name].join(", ") : province.name,
    province: { code: province.code, name: province.name },
    expertise: [...new Set(expertise)],
  }));

  return {
    people,
    expertise: [...new Set(people.flatMap((person) => person.expertise))].sort((a, b) =>
      a.localeCompare(b, "id"),
    ),
    note: "Direktori ini memuat profil yang tersedia untuk publik.",
    map: consultantMap,
  };
}
