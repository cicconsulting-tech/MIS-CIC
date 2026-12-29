import type { LandingContact } from "./landing.types";

/**
 * Kontak resmi yang sudah dikonfirmasi, satu sumber untuk bagian Kontak dan footer. Yang belum
 * dikonfirmasi (WhatsApp dan media sosial) hanya ada di `fixtures/preview.ts`, supaya tidak ikut
 * build produksi; sesudah dikonfirmasi, pindahkan ke sini.
 */
export const publicContact: LandingContact = {
  email: "coreisec.consulting@gmail.com",
  website: "coreisecconsulting.my.id",
  address: {
    place: "Menara Rajawali, Level 7-1",
    area: "Kawasan Mega Kuningan, Jakarta Selatan 12950",
  },
};
