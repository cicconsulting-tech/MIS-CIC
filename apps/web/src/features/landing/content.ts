import {
  Building2,
  ClipboardCheck,
  FilePen,
  FileSearch,
  MapPinned,
  RefreshCw,
  Store,
  Workflow,
} from "lucide-react";
import { publicContact } from "./contact";
import type { LandingContent } from "./landing.types";
import { publicStatistics } from "./statistics";

/** Pengunjung halaman depan terutama calon klien. Tim dan konsultan pindah lewat tab di sana. */
export const loginHref = "/portal/masuk";

/**
 * Isi halaman biasa. Diambil dari isi bawaan prototipe dan **belum disetujui** sebagai teks resmi:
 * daftar persetujuannya ada di docs/07-prototype/COMPONENT_INVENTORY.md bagian 9.
 *
 * Sengaja tidak ada: angka, klaim, mitra, testimoni, dan profil konsultan (Q-04). Semuanya menunggu
 * persetujuan pemilik proyek; contohnya hanya ada di `fixtures/preview.ts`. Kontak ada di `contact.ts`.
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
    lead: "Layanan konsultasi, assessment kesyar'ian, penataan sistem bisnis, dan pendampingan untuk membantu mewujudkan bisnis yang sesuai dengan prinsip syariah.",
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
    // Nama dan urutan dari pemilik proyek (31 Desember 2026). Deskripsi resminya belum ada.
    items: [
      { title: "Assessment Kesyar'ian Bisnis", icon: ClipboardCheck, accent: "brand" },
      { title: "Shariah Corporate Re-Modeling", icon: Building2, accent: "accent" },
      { title: "Pre-Assessment Business Syariah", icon: FileSearch, accent: "ink" },
      { title: "Offline Business Diagnostic Visit", icon: MapPinned, accent: "brand" },
      { title: "Opening & Stabilization Program", icon: Store, accent: "accent" },
      { title: "Penataan Sistem Bisnis & Pendampingan Eksekusi", icon: Workflow, accent: "ink" },
      { title: "SBMC Kaffah Conversion (30 Hari)", icon: RefreshCw, accent: "brand" },
      { title: "Review & Redrafting Akad Syariah", icon: FilePen, accent: "accent" },
    ],
  },
  statistics: publicStatistics,
  callToAction: {
    title: "Siap menata bisnis Anda?",
    lead: "Layanan digital CORe ISEC sedang dipersiapkan. Pendaftaran member dan pengajuan konsultasi lewat website ini belum dibuka.",
  },
  contact: publicContact,
  footer: {
    about: "Konsultan bisnis syariah untuk UMKM hingga perusahaan.",
    portal: [{ label: "Masuk portal", href: loginHref }],
  },
};
