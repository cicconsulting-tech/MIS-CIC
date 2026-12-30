import type { PublicConsultant } from "@cic/contracts";

export type PublishedConsultant = Omit<PublicConsultant, "publicId"> & { id: string };

export interface PublishedConsultantReader {
  /** Hanya konsultan sah yang tidak disembunyikan dan persetujuan publikasinya masih berlaku. */
  listPublished(): Promise<PublishedConsultant[]>;
}

type Dependencies = {
  consultants: PublishedConsultantReader;
  publicIdOf: (consultantId: string) => Promise<string>;
};

export function createListPublicConsultants({ consultants, publicIdOf }: Dependencies) {
  return async (): Promise<PublicConsultant[]> =>
    Promise.all(
      (await consultants.listPublished()).map(async ({ id, ...profile }) => ({
        publicId: await publicIdOf(id),
        ...profile,
      })),
    );
}
