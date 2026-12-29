import { ClipboardCheck, FileCheck, Handshake, Mail, MapPin } from "lucide-react";
import type { LandingContent } from "./landing.types";
import { publicStatistics } from "./statistics";

/** Pengunjung halaman depan terutama calon klien. Tim dan konsultan pindah lewat tab di sana. */
export const loginHref = "/portal/masuk";

/**
 * Isi halaman biasa. Diambil dari isi bawaan prototipe dan **belum disetujui** sebagai teks resmi:
 * daftar persetujuannya ada di docs/07-prototype/COMPONENT_INVENTORY.md bagian 9.
 *
 * Sengaja tidak ada: angka, klaim, mitra, testimoni, dan profil konsultan (Q-04). Semuanya menunggu
 * persetujuan pemilik proyek; contohnya hanya ada di `fixtures/preview.ts`. Email dan alamat diberikan
 * 29 Desember 2026; WhatsApp menunggu kepastian kode negaranya, dan jam layanan belum ada.
 * Mengubah urutan atau nama tahap cukup di `journey.steps`.
 */
export const landingContent: LandingContent = {
  sections: [
    { id: "profil", label: "Profil" },
    { id: "alur", label: "Alur" },
    { id: "layanan", label: "Layanan" },
    { id: "kontak", label: "Kontak" },
  ],
  hero: {
    label: "Konsultan bisnis syariah",
    title: "Tata bisnis Anda bersama",
    highlight: "konsultan syariah",
    lead: "Initial Business Check, Pre-Assessment, dan pendampingan oleh konsultan alumni AKBS di berbagai daerah.",
    primary: { label: "Kenali layanan kami", href: "#layanan" },
  },
  about: {
    eyebrow: "PROFIL",
    title: "Tentang CORe ISEC",
    lead: "Lembaga konsultan bisnis syariah yang membantu UMKM hingga perusahaan menata keuangan, SDM, akad kemitraan, dan strategi usaha.",
  },
  journey: {
    steps: [
      { title: "Gabung member" },
      { title: "Konsultasi awal" },
      { title: "Assessment" },
      { title: "Presentasi hasil" },
      { title: "Pendampingan" },
    ],
    note: "Pendaftaran member dan pengajuan konsultasi lewat website belum dibuka.",
  },
  services: {
    eyebrow: "LAYANAN",
    title: "Layanan kami",
    items: [
      {
        title: "Initial Business Check",
        icon: ClipboardCheck,
        accent: "brand",
        points: [
          "Pemeriksaan awal kondisi usaha",
          "Keuangan dan SDM",
          "Operasional",
          "Kepatuhan syariah",
        ],
      },
      {
        title: "Pre-Assessment",
        icon: FileCheck,
        accent: "accent",
        points: ["Penilaian mendalam sebelum pendampingan", "Rekomendasi prioritas"],
      },
      {
        title: "Pendampingan",
        icon: Handshake,
        accent: "ink",
        points: ["Penerapan rekomendasi sampai berjalan", "Follow up rutin"],
      },
    ],
  },
  statistics: publicStatistics,
  contact: {
    title: "Siap menata bisnis Anda?",
    lead: "Layanan digital CORe ISEC sedang dipersiapkan. Pendaftaran member dan pengajuan konsultasi lewat website ini belum dibuka.",
    details: [
      { term: "Email", value: "coreisec.consulting@gmail.com", icon: Mail },
      {
        term: "Alamat",
        value:
          "Menara Rajawali, Level 7-1, Jl. Dr. Ide Anak Agung Gde Agung Lot 5.1, Kawasan Mega Kuningan, Kel. Kuningan Timur, Kec. Setiabudi, Jakarta Selatan, DKI Jakarta 12950",
        icon: MapPin,
      },
    ],
  },
  footer: {
    about: "Konsultan bisnis syariah untuk UMKM hingga perusahaan.",
    portal: [{ label: "Masuk portal", href: loginHref }],
  },
};
