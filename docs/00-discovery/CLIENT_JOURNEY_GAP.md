# Celah Alur Calon Klien

**Status:** analisis, 27 Desember 2026, terhadap kode `e73e1b1` · **Bagian 1A memakai daftar tahap bagan "Alur Calon Klien CIC — Dari Pra-Assessment hingga Konsultasi Profesional" yang ditulis pemilik proyek.** Gambar bagannya sendiri belum diterima, jadi urutan cabang, pelaku setiap langkah, dan syaratnya masih harus dicocokkan. Acuan lain: perjalanan klien di spesifikasi asli (bab 4.3, 4.4, 4.12, 4.13, 4.18), prototipe, [PHASE_4_PLAN 2A](../06-planning/PHASE_4_PLAN.md), dan [roadmap](../06-planning/IMPLEMENTATION_ROADMAP.md).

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

## 1A. Menurut langkah di bagan

| # | Langkah | Tahap CRM | Keadaan | Tempatnya nanti |
|---|---|---|---|---|
| 1 | Form awal calon klien | 1 | 🟡 Diisi Tim Pusat | Akun di P4-12, kebutuhannya di P4-14 |
| 2 | Screening | 2 | ✅ Kelayakan | – |
| 3 | Penjadwalan | 3–4 | 🟡 Hanya tanggal follow up | K1, jadwal manual |
| 4 | Pra-assessment meeting | 4–5 | ⬜ | K1; proyek jenis Assessment sudah bisa ada |
| 5 | Worksheet internal | 5 | ⬜ | Phase 7, sebagai kiriman **internal** yang tidak pernah bisa dibagikan ke klien |
| 6 | Review dan QA pusat | 5 | ⬜ | Phase 7, sesudah persetujuan ketua |
| 7 | Laporan akhir dan slide presentasi | 5 | ⬜ | Phase 7, sebagai dua jenis kiriman |
| 8 | Online review meeting | 6 | ⬜ | K1 dan K4 |
| 9 | Pengiriman dokumen | 6 | ⬜ | Phase 9; hanya yang lolos QA dan sengaja dibagikan |
| 10 | Keputusan visit atau tanpa visit | 6–7 | ⬜ **Baru** | K5 |
| 11 | Proposal, scope, dan akad | 7 | 🟡 Tahap Akad saja | K3 dan K6 |
| 12 | Konfirmasi administrasi | 7 | ⬜ **Baru** | K6; syarat proyek Pendampingan |
| 13 | Kick-off dan pendampingan profesional | 8–9 | 🟡 Tahap CRM saja | Proyek jenis Pendampingan |

**Yang berubah sesudah membaca daftar ini:**

- **Dua masa kerja yang berbeda**, dipisahkan Akad: assessment (langkah 4–9) dan pendampingan (langkah 13). Keduanya proyek, dengan syarat masuk yang berbeda.
- **Assessment menghasilkan beberapa jenis dokumen**, dan satu di antaranya internal. Rancangan Phase 7 baru mengenal satu kiriman per penugasan.
- **Dua langkah tidak ada** di spesifikasi, prototipe, maupun roadmap: keputusan visit dan konfirmasi administrasi. Proposal dan scope hanya disebut sebagai nama folder.
- **Rapat dibutuhkan dua kali** sebelum Akad, jadi jadwal manual (K1) lebih penting daripada yang tertulis sebelumnya.
- **Istilah peran berbeda** dari empat peran proyek yang dirancang; lihat bagian 4.

## 2. Kebutuhan yang belum punya tugas di roadmap

| # | Kebutuhan | Asal | Usulan |
|---|---|---|---|
| K1 | Jadwal konsultasi awal dan link rapat yang diisi manual | MVP_SCOPE 1B, baris 12A | Tugas kecil tersendiri di modul `clients`, sesudah sprint ini |
| K2 | Hubungan proyek dengan tahap CRM | Spesifikasi 4.4 dan 4.12 | Q-47 dan Q-48 |
| K3 | Bukti akad sebelum modul keuangan ada | Spesifikasi 4.12 | Tetap di luar aplikasi selama MVP; diputuskan bersama Phase 10 |
| K4 | Materi dan hasil presentasi ke klien | Spesifikasi 4.3 tahap 8 | Masuk rencana rinci Phase 7, sebagai tautan seperti Q-40 |
| K5 | Keputusan visit atau tanpa visit, beserta alasannya | Bagan | Dicatat pada hasil assessment, Phase 7; Q-56 |
| K6 | Proposal, scope, dan konfirmasi administrasi | Bagan | Di sprint ini hanya konfirmasi bahwa syaratnya terpenuhi. Proposal dan scope sebagai tautan, sesudah Phase 7; Q-55 |

## 3. Tiga alur yang berbeda

| Alur | Menjawab | Tempat | Keadaan |
|---|---|---|---|
| **CRM**, 11 tahap | Sejauh mana hubungan dengan klien | `clients` | Berjalan |
| **Proyek**: Persiapan, Berjalan, Ditunda, Selesai, Dibatalkan | Keadaan kerja tim | `projects` | Belum ada |
| **Assessment**: penugasan sampai lolos QA | Keadaan satu hasil kerja | `assignments` | Belum ada; daftar tahapnya Q-31 |

**Temuan utama.** IBC dan Pre-Assessment dikerjakan **sebelum** Akad, sedangkan penugasan wajib berada di dalam proyek ([ADR-0007](../01-architecture/adr/ADR-0007-assignment-belongs-to-project.md)). **Diputuskan sementara 27 Desember 2026** (Q-47 dan Q-48): proyek assessment boleh ada sebelum Akad bagi klien yang Layak, proyek pendampingan butuh Akad dan syarat administrasi, dan proyek tidak pernah mengubah tahap CRM secara otomatis.

Aturan yang sudah berlaku tidak berubah: Akad tetap wajib sebelum tahap 8, 9, dan 10.

### Satu fondasi proyek, dua jenis

**Disetujui 27 Desember 2026: satu modul `projects` dengan jenis `assessment` dan `engagement`.** Anggota, kode, status, delegasi, dan riwayatnya sama. Yang berbeda hanya syarat pembuatannya. Dua modul terpisah akan menggandakan aturan akses, bagian yang paling berisiko bila berbeda.

**Disetujui 27 Desember 2026: pendampingan adalah proyek baru** yang menunjuk proyek assessment asalnya, bukan kelanjutannya.

| | Proyek baru, ditautkan | Melanjutkan proyek yang sama |
|---|---|---|
| Akses data klien | Berakhir bersama assessment, lalu diberikan ulang menurut kebutuhan | Akses lama terbawa ke pekerjaan yang berbeda |
| Tim | Boleh berbeda | Tercampur |
| Tidak jadi Akad | Assessment tetap Selesai dengan rapi | Proyek menggantung atau Dibatalkan |
| Nilai kontrak dan imbalan nanti | Satu proyek satu kesepakatan | Pekerjaan berbayar dan sebelum Akad tercampur |
| Kekurangan | Dua kode untuk satu klien | – |

Tautan asal tidak wajib, karena ada klien yang datang tanpa assessment. Susunan tim boleh disalin sebagai isian awal; **delegasi tidak pernah ikut disalin**.

## 4. Peran sistem dan peran proyek

| | Peran sistem | Peran proyek |
|---|---|---|
| Daftar | Super Admin, Manajemen, Operasional, QA, Marketing, Konsultan, dan Member (P4-11) | Ketua, PIC Pusat, Konsultan, QA proyek |
| Berlaku | Seluruh aplikasi | Satu proyek, selama masih anggota dan proyeknya belum ditutup |
| Diberikan oleh | Super Admin, lewat Pengguna | Pengelola proyek |

**Istilah di bagan, dan padanan yang diusulkan (Q-54):**

| Istilah di bagan | Jenis | Padanan |
|---|---|---|
| Admin/PMO | Peran sistem | Operasional; Super Admin juga bisa. Tidak perlu peran baru |
| Project Leader | Peran proyek | Ketua (`lead`): memimpin isi pekerjaan dan menyetujui hasil sebelum QA |
| Project Manager | Peran proyek, **menunggu owner** | Usulan: PIC Pusat (`pic`), untuk jadwal, anggota, dan administrasi |
| Eksekutor | Peran proyek | Konsultan (`consultant`) |
| Reviewer Pusat | Peran proyek | QA proyek (`qa`), hanya untuk pemegang peran sistem QA |
| Supervising Lead | **Belum ada padanannya; menunggu owner** | Usulan: peran proyek baru yang hanya melihat dan mengawasi |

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
