import { memberConsentTexts } from "@cic/contracts";

export type ConsentText = { version: string; body: string };

/** Hanya untuk menguji pendaftaran di development, atas persetujuan pemilik proyek 30 Desember 2026. */
const DEVELOPMENT_CONSENT: ConsentText = {
  version: "uji-development-1",
  body: `TEKS UJI DEVELOPMENT, BUKAN PERSETUJUAN RESMI

Halaman ini hanya untuk menguji pendaftaran Member CORe ISEC Consulting dengan akun uji. Jangan memakai data pribadi atau data usaha yang sebenarnya.

Dengan mencentang kotak di bawah, Anda mengizinkan nama, email akun Google uji, dan isian contoh Anda disimpan di lingkungan development untuk keperluan pengujian. Data uji bisa dihapus kapan saja.`,
};

/**
 * Teks persetujuan yang berlaku di lingkungan itu. Teks uji tidak dikenal di production, jadi
 * pendaftaran tetap tertutup di sana walau sakelar databasenya menunjuk versi uji.
 */
export const consentTextsFor = (environment: string): readonly ConsentText[] =>
  environment === "development" ? [...memberConsentTexts, DEVELOPMENT_CONSENT] : memberConsentTexts;
