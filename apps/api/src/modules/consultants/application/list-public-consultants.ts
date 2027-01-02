import type { PublicConsultant, PublicConsultantsResponse } from "@cic/contracts";

export type PublishedConsultant = Omit<PublicConsultant, "publicId"> & { id: string };

export type PublicConsultantPage = PublicConsultantsResponse["data"];

export interface PublishedConsultantReader {
  /** Semua konsultan yang tidak diarsipkan dan tidak disembunyikan, sehalaman demi sehalaman. */
  listPublished(page: number): Promise<{ consultants: PublishedConsultant[]; hasMore: boolean }>;
}

type Dependencies = {
  consultants: PublishedConsultantReader;
  publicIdOf: (consultantId: string) => Promise<string>;
};

export function createListPublicConsultants({ consultants, publicIdOf }: Dependencies) {
  return async (page: number): Promise<PublicConsultantPage> => {
    const found = await consultants.listPublished(page);
    const profiles = await Promise.all(
      found.consultants.map(
        // Disebut satu per satu: kolom baru di pembacanya tidak ikut keluar tanpa sengaja.
        async ({
          id,
          displayName,
          city,
          province,
          expertise,
          industries,
        }): Promise<PublicConsultant> => ({
          publicId: await publicIdOf(id),
          displayName,
          province: { code: province.code, name: province.name },
          ...(city ? { city } : {}),
          expertise,
          industries,
        }),
      ),
    );
    return { profiles, nextPage: found.hasMore ? page + 1 : null };
  };
}
