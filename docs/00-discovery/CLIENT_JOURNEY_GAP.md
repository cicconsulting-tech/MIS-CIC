# Celah Alur Calon Klien

**Status:** analisis, 27 Desember 2026, terhadap kode `e73e1b1` · **Belum dibandingkan dengan bagan "Alur Calon Klien CIC"**, karena bagannya belum diterima. Yang dipakai: perjalanan klien di spesifikasi asli (bab 4.3, 4.4, 4.12, 4.13, 4.18), prototipe, [PHASE_4_PLAN 2A](../06-planning/PHASE_4_PLAN.md), dan [roadmap](../06-planning/IMPLEMENTATION_ROADMAP.md). Bila bagan berbeda, dokumen ini diperbarui sebelum sprintnya disetujui.

**Tanda:** ✅ tersedia · 🟡 sebagian · ⬜ belum

## 1. Menurut tahap

| # | Tahap | Yang tersedia | Yang belum | Rencana |
|---|---|---|---|---|
| 1 | Lead masuk | 🟡 Tim Pusat menambah klien, dengan sumber dan PIC | Member mendaftar dan mengajukan sendiri; tautan sumber per acara atau orang | P4-11 sampai P4-14; tautan sumber Phase 11 |
| 2 | Kualifikasi | ✅ Kelayakan: Layak, Belum Layak, Perlu Data | – | – |
| 3 | Follow up | ✅ Jadwal, hasil, riwayat, penanda terlambat, dan Beranda PIC | Masuk To-do PIC otomatis | Sesudah MVP |
| 4 | Konsultasi awal | 🟡 Tahap CRM saja | Tanggal, jam, dan link rapat yang diisi manual | **Belum punya tugas**; lihat bagian 2 |
| 5 | IBC / Pre-Assessment | 🟡 Tahap CRM saja | Proyek, tim, delegasi, penugasan, kiriman hasil, persetujuan ketua, QA, dan revisi | Phase 6 dan 7 |
| 6 | Presentasi hasil | 🟡 Tahap CRM saja | Materi dan hasil pertemuan; hasil dibagikan ke klien | Phase 7 dan 9 |
| 7 | Akad | 🟡 Tahap wajib sebelum pendampingan, dijaga server | Bukti, nilai, dan termin akad | Phase 10; di MVP dicatat di luar aplikasi |
| 8 | Pendampingan | 🟡 Tahap CRM saja | Ruang Proyek | Phase 6 |
| 9 | Pendampingan lanjutan | 🟡 Tahap dan follow up manual | Follow up rutin otomatis | Phase 11 |
| 10 | Selesai | ✅ Beserta aturan membuka kembali | Laporan akhir dan arsip proyek | Phase 6 dan 7 |
| 11 | Tidak lanjut | ✅ Alasan wajib | – | – |

Portal klien (progres, hasil, pendampingan) seluruhnya ⬜: Phase 4 untuk pengajuan, Phase 9 untuk sisanya.

## 2. Kebutuhan yang belum punya tugas di roadmap

| # | Kebutuhan | Asal | Usulan |
|---|---|---|---|
| K1 | Jadwal konsultasi awal dan link rapat yang diisi manual | MVP_SCOPE 1B, baris 12A | Tugas kecil tersendiri di modul `clients`, sesudah sprint ini |
| K2 | Hubungan proyek dengan tahap CRM | Spesifikasi 4.4 dan 4.12 | Q-47 dan Q-48 |
| K3 | Bukti akad sebelum modul keuangan ada | Spesifikasi 4.12 | Tetap di luar aplikasi selama MVP; diputuskan bersama Phase 10 |
| K4 | Materi dan hasil presentasi ke klien | Spesifikasi 4.3 tahap 8 | Masuk rencana rinci Phase 7, sebagai tautan seperti Q-40 |

## 3. Tiga alur yang berbeda

| Alur | Menjawab | Tempat | Keadaan |
|---|---|---|---|
| **CRM**, 11 tahap | Sejauh mana hubungan dengan klien | `clients` | Berjalan |
| **Proyek**: Persiapan, Berjalan, Ditunda, Selesai, Dibatalkan | Keadaan kerja tim | `projects` | Belum ada |
| **Assessment**: penugasan sampai lolos QA | Keadaan satu hasil kerja | `assignments` | Belum ada; daftar tahapnya Q-31 |

**Temuan utama.** IBC dan Pre-Assessment ada di tahap 5, **sebelum** Akad di tahap 7, sedangkan penugasan wajib berada di dalam proyek ([ADR-0007](../01-architecture/adr/ADR-0007-assignment-belongs-to-project.md)). Jadi proyek harus bisa dibuat sebelum Akad. Spesifikasi juga menyebut proyek dibuat saat klien "layak dan siap dikerjakan", sementara tahap CRM "Proyek berjalan" baru sesudah Akad. Keduanya hanya sejalan bila **proyek dan tahap CRM tidak saling menentukan**. Itu usulan Q-47 dan Q-48.

Aturan yang sudah berlaku tidak berubah: Akad tetap wajib sebelum tahap 8, 9, dan 10.

## 4. Peran sistem dan peran proyek

| | Peran sistem | Peran proyek |
|---|---|---|
| Daftar | Super Admin, Manajemen, Operasional, QA, Marketing, Konsultan, dan Member (P4-11) | Ketua, PIC Pusat, Konsultan, QA proyek |
| Berlaku | Seluruh aplikasi | Satu proyek, selama masih anggota dan proyeknya belum ditutup |
| Diberikan oleh | Super Admin, lewat Pengguna | Pengelola proyek |

Peran proyek tidak pernah menambah izin sistem. "Konsultan Pusat" dan "Konsultan Daerah" di prototipe diusulkan sebagai keterangan, bukan peran (Q-29). Keuangan dan Koordinator Wilayah tetap ditunda.

## 5. Dependency dan prioritas MVP

| Urutan | Bagian | Bergantung pada | Prioritas |
|---|---|---|---|
| 1 | Member: P4-11, P4-12, P4-13 | Login dan pengguna yang ada | Wajib MVP |
| 1 | Proyek minimal: proyek, anggota, delegasi | Klien dan konsultan yang ada | Wajib MVP |
| 2 | Pengajuan konsultasi: P4-14 | P4-12 dan tahap klien | Wajib MVP |
| 2 | Program, penugasan, tautan hasil, ketua, dan QA | Proyek minimal; Q-02, Q-15, dan Q-31 | Wajib MVP |
| 3 | Portal progres dan hasil | Dua baris di atas | Wajib MVP |
| – | Papan tugas, notulensi, dokumen, keuangan, formulir | – | Sesudah MVP |

Dua baris pertama tidak saling bergantung, jadi bisa dikerjakan paralel. Rencananya di [SPRINT_MEMBER_PROJECT](../06-planning/SPRINT_MEMBER_PROJECT.md).
