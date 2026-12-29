import type { LandingContact } from "./landing.types";

/**
 * Kontak resmi, satu sumber untuk bagian Kontak dan footer, di halaman biasa maupun mode demo.
 * Dikonfirmasi pemilik CORe ISEC pada 29 Desember 2026. Kontak lain ditambahkan sesudah dikonfirmasi.
 */
export const publicContact: LandingContact = {
  whatsapp: { number: "+62 852-8483-7710", href: "https://wa.me/6285284837710" },
  email: "coreisec.consulting@gmail.com",
  website: { label: "coreisecconsulting.my.id", href: "https://coreisecconsulting.my.id/" },
  address: {
    place: "Menara Rajawali, Level 7-1",
    area: "Kawasan Mega Kuningan, Jakarta Selatan 12950",
  },
  socials: [
    { platform: "instagram", handle: "coreisec.consulting" },
    { platform: "youtube", handle: "COReISECTV" },
  ],
};
