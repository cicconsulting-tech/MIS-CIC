import { consultantMap } from "./consultant-map";
import type { ConsultantDirectory } from "./landing.types";

// Draft frontend integration point. The normal landing entry does not call it.
const directoryPath = "/api/v1/public/landing/consultants";

type DirectoryProfile = {
  publicId: string;
  displayName: string;
  province: { code: string; name: string };
  city?: string;
  expertise: string[];
};

export type DirectoryResponseDraft = { data: { profiles: DirectoryProfile[] } };

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const text = (value: unknown): value is string =>
  typeof value === "string" && value.length <= 160 && value.trim() === value && value.length > 0;

function isProfile(value: unknown): value is DirectoryProfile {
  return (
    record(value) &&
    text(value.publicId) &&
    text(value.displayName) &&
    record(value.province) &&
    typeof value.province.code === "string" &&
    /^\d{2}$/.test(value.province.code) &&
    text(value.province.name) &&
    (value.city === undefined || text(value.city)) &&
    Array.isArray(value.expertise) &&
    value.expertise.length <= 20 &&
    value.expertise.every(text)
  );
}

export async function loadPublicDirectory(
  signal: AbortSignal,
  transport: typeof fetch = fetch,
): Promise<ConsultantDirectory> {
  const response = await transport(directoryPath, {
    method: "GET",
    credentials: "omit",
    headers: { Accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error("Direktori tidak tersedia.");

  const body: unknown = await response.json();
  const profiles = record(body) && record(body.data) ? body.data.profiles : undefined;
  if (
    !Array.isArray(profiles) ||
    profiles.length > 100 ||
    !profiles.every(isProfile) ||
    new Set(profiles.map(({ publicId }) => publicId)).size !== profiles.length
  ) {
    throw new Error("Format direktori tidak valid.");
  }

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
