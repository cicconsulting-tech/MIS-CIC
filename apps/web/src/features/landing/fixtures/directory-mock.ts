import type { PublicConsultantsResponse } from "@cic/contracts";
import { consultantMap } from "../consultant-map";
import { loadPublicDirectory } from "../directory-api";
import type { LandingDirectorySource } from "../landing.types";

const data: PublicConsultantsResponse = {
  data: {
    profiles: [
      {
        publicId: "00000000000000000000000000000001",
        displayName: "Konsultan Contoh A",
        province: { code: "35", name: "Jawa Timur" },
        city: "Surabaya",
        expertise: ["Keuangan Syariah", "SDM"],
        industries: ["Kuliner", "Retail"],
      },
      {
        publicId: "00000000000000000000000000000002",
        displayName: "Konsultan Contoh B",
        province: { code: "13", name: "Sumatera Barat" },
        city: "Padang",
        expertise: ["Strategi Bisnis"],
        industries: ["Pendidikan"],
      },
      {
        publicId: "00000000000000000000000000000003",
        displayName: "Konsultan Contoh C",
        province: { code: "35", name: "Jawa Timur" },
        city: "Malang",
        expertise: ["Operasional"],
        industries: [],
      },
      {
        publicId: "00000000000000000000000000000004",
        displayName: "Konsultan Contoh D",
        province: { code: "34", name: "DI Yogyakarta" },
        expertise: ["SDM", "Strategi Bisnis"],
        industries: ["Kuliner"],
      },
    ],
    nextPage: null,
  },
};

export const mockDirectorySource: LandingDirectorySource = {
  notice:
    "Data Demo — Peta, peringkat, dan profil konsultan pada pratinjau ini memakai data fiktif.",
  map: consultantMap,
  load: async (signal) => ({
    ...(await loadPublicDirectory(signal, async () => Response.json(data))),
    note: "Data Demo — Profil dan persebaran di atas adalah contoh.",
  }),
};
