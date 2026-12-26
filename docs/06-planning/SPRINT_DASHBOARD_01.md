# Sprint Dashboard-01: Dashboard Internal dan What's New

**Tujuan:** Beranda yang berguna untuk pekerjaan harian Tim Pusat, dan pemberitahuan fitur baru di header. Dokumen ini satu-satunya acuan sprint, termasuk daftar Batch UAT-nya. Aturan mainnya di [GIT_WORKFLOW bagian 7 sampai 9](../05-development/GIT_WORKFLOW.md#7-pemeriksaan-menurut-risiko).

**Dimulai:** 27 Desember 2026 dari `development` `097bb7d`, atas permintaan pemilik proyek.

## Tugas

| Tugas | Pemilik | Branch | Risiko | Status |
|---|---|---|---|---|
| DSH-01 Dashboard internal (P4-15) | Claude | `feature/internal-dashboard` | Tinggi: hak akses dan data per kolom | Pull Request dibuka |
| WNW-01 What's New dan integrasi header | Codex | `feature/whats-new` | Ditentukan Codex di Pull Request-nya | Dikerjakan |
| UIF-01 Perbaikan favicon yang masih salah | Codex | Branch `fix/*` terpisah, sesudah WNW-01 selesai | Rendah | Menunggu WNW-01 |

## Pembagian file

| Area | Pemilik | Pihak lain |
|---|---|---|
| Folder fitur What's New beserta unit test-nya | Codex | Claude tidak mengubah |
| `apps/web/src/app/AppLayout.tsx`, perubahan minimal untuk header | Codex | Claude tidak mengubah selama WNW-01; bila perlu, koordinasi dulu |
| `apps/web/src/components/templates/DashboardLayout/` | Tidak seorang pun | Codex dan Claude tidak mengubah tanpa koordinasi tambahan |
| Berkas favicon dan tautannya di `apps/web/*.html` | Codex (UIF-01) | Claude tidak mengubah |
| `apps/web/src/features/home/`, `apps/api/src/modules/reporting/`, `packages/contracts/src/dashboard.ts` | Claude | Codex tidak mengubah |
| Modul `clients` dan `consultants` di API dan web | Claude | Codex tidak mengubah |
| `app.ts`, `composition-root.ts`, `packages/contracts/src/index.ts` | Claude selama sprint ini | Codex berkoordinasi dulu |
| Dokumen ini, PROGRESS, dan roadmap | Claude | Codex melaporkan lewat Pull Request |

Migration, dependency, dan `package.json` tidak diubah oleh siapa pun di sprint ini tanpa persetujuan pemilik proyek.

## DSH-01 Dashboard internal

Tidak ada aturan bisnis baru. Definisinya dari [PHASE_4_PLAN](PHASE_4_PLAN.md) 2B, 2E, P4-09, dan P4-15, serta Q-42 sampai Q-45. Tanpa migration, izin baru, dependency, atau pemuatan berkala.

| Bagian | Isi | Yang melihat |
|---|---|---|
| Aksi cepat | Tautan ke halaman yang sudah ada, dengan izin yang sama dengan menunya | Semua, sesuai izin |
| Angka klien | Klien baru minggu ini dan Konversi Lead ke Akad, dengan query yang sama dengan papan CRM | `clients.read` cakupan `all` |
| Klien per tahap | Semua tahap yang berlaku; Selesai dan Tidak lanjut dipisah. Setiap tahap membuka Data Klien tersaring | Sama |
| Angka follow up | Belum di-follow up dan terlambat, semua PIC | Ditambah `clients.notes.read`; QA tidak |
| Follow up saya | Yang PIC-nya pengguna itu: jatuh tempo hari ini dan terlambat menurut WIB, paling banyak 10 per bagian beserta jumlah sebenarnya | Sama |
| Angka konsultan | Bersedia, dari semua profil yang tidak diarsipkan | `consultants.read` cakupan `all` |

- **Konsultan** ditolak server (403), dan Beranda-nya hanya memuat aksi cepat.
- Bagian yang tidak boleh dilihat **tidak dibaca dan tidak ada** di jawaban, bukan nol.
- **Tidak termasuk:** member baru (menunggu P4-13), peta dan tren (Phase 11), agenda (Phase 8), serta Beranda Konsultan.
- **Batas yang diketahui:** angka "semua PIC" membuka papan CRM, karena Data Klien belum punya saringan follow up.
- **Pemakaian D1**, diukur di lokal dengan data sintetis dan satu follow up per klien, satu batch untuk klien:

  | Klien | Tanpa follow up (QA) | Dengan follow up |
  |---|---|---|
  | 300 | 315 baris | 992 baris |
  | 3.000 | 3.315 baris | 10.442 baris |

  Selisihnya hampir seluruhnya dari "Belum di-follow up". Target Phase 11 (di bawah 2.000 baris) terpenuhi sampai sekitar 600 klien; sesudah itu perlu ditinjau.

## Batch UAT

Dijalankan sekali di akhir sprint, di development, dengan data fiktif.

| # | Skenario | Lulus bila | Hasil |
|---|---|---|---|
| G1 | Beranda dibuka Super Admin, Manajemen, Operasional, dan Marketing | Angkanya sama dengan papan CRM, Data Klien, dan Database Konsultan | |
| G2 | QA membuka Beranda, dan jawaban API-nya diperiksa | Tidak ada isi, angka, atau judul follow up, juga saat memuat | |
| G3 | Konsultan membuka Beranda dan memanggil `/api/v1/dashboard/summary` | Hanya aksi cepat; API 403 | |
| G4 | Follow up jatuh tempo hari ini, dilihat sebelum dan sesudah pukul 00.00 WIB | Pindah dari "Hari ini" ke "Terlambat" | |
| G5 | Selesaikan follow up dari Beranda, lalu kembali | Hilang dari daftar dan angkanya berkurang | |
| G6 | Izin catatan dicabut atau akun berganti selagi Beranda terbuka | Data lama tidak tersisa di layar | |
| G7 | Tekan setiap tahap dan setiap aksi cepat | Membuka halaman yang benar dengan saringannya | |
| G8 | Tanpa klien, jaringan putus, 375 px, dan satu HP sungguhan | Pesannya jelas, bisa dicoba lagi, tanpa gulir mendatar | |
| G9 | CPU `/dashboard/summary` di Observability | p95 di bawah 10 ms | |
| W1 | What's New | Skenarionya diisi dari Pull Request Codex | |
| I1 | Favicon di halaman depan, dashboard, dan halaman tidak ditemukan; tab baru dan tanpa cache | Logo yang benar tampil di ketiganya | |

## Akhir sprint

- [ ] Semua tugas Integrated dengan CI hijau.
- [ ] Tinjauan independen DSH-01 oleh Codex, dan What's New oleh Claude.
- [ ] `pnpm check` lulus di komputer sendiri pada commit yang akan dipasang.
- [ ] Satu pemasangan development atas persetujuan pemilik proyek, lalu smoke test dan Batch UAT.

## Terbawa dari sebelumnya

Tetap terbuka dan tidak ditutup oleh sprint ini:

- **[Sprint EOR-01](SPRINT_EOR_01.md)** belum Verified: [langkah pemilik di Batch UAT M1](BATCH_UAT_M1.md#langkah-pemilik) (F2, HP sungguhan, 1.9, CPU, dan data acuan).
- **D1 di Batch UAT M1 perlu diulang** untuk login Google: PR #132 mengubahnya sesudah UAT di `0e289db`.
- **INC-01** masih OPEN, dan **production sudah menjalankan commit yang lebih baru daripada yang tercatat**; lihat [PROGRESS](PROGRESS.md#lingkungan).
- **TD-16**, **TD-18** (sisa lintas tab), dan **TD-24** (tinjauan independen) di [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
