import { type DirectoryResponseDraft, loadPublicDirectory } from "../directory-api";
import type { LandingDirectorySource } from "../landing.types";

const data: DirectoryResponseDraft = {
  data: {
    profiles: [
      {
        publicId: "mock-a",
        displayName: "Konsultan Contoh A",
        province: { code: "35", name: "Jawa Timur" },
        city: "Surabaya",
        expertise: ["Keuangan Syariah", "SDM"],
      },
      {
        publicId: "mock-b",
        displayName: "Konsultan Contoh B",
        province: { code: "13", name: "Sumatera Barat" },
        city: "Padang",
        expertise: ["Strategi Bisnis"],
      },
      {
        publicId: "mock-c",
        displayName: "Konsultan Contoh C",
        province: { code: "35", name: "Jawa Timur" },
        city: "Malang",
        expertise: ["Operasional"],
      },
      {
        publicId: "mock-d",
        displayName: "Konsultan Contoh D",
        province: { code: "34", name: "DI Yogyakarta" },
        expertise: ["SDM", "Strategi Bisnis"],
      },
    ],
  },
};

export const mockDirectorySource: LandingDirectorySource = {
  notice:
    "Pratinjau integrasi direktori. Seluruh profil konsultan di halaman ini adalah data contoh.",
  load: async (signal) => ({
    ...(await loadPublicDirectory(signal, async () => Response.json(data))),
    note: "Seluruh profil yang ditampilkan adalah data contoh.",
  }),
};
