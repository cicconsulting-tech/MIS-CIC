# Progress

Keadaan sekarang saja, paling banyak sekitar 5 KB. Diperbarui saat milestone ditutup. Histori, keputusan lama, dan buktinya ada di [PROGRESS_ARCHIVE](PROGRESS_ARCHIVE.md); dibaca hanya bila dibutuhkan. Arti status ada di [GIT_WORKFLOW bagian 8](../05-development/GIT_WORKFLOW.md#8-status-pekerjaan).

**Diperbarui:** 29 Desember 2026

## Fokus

**[Rencana pengembangan cepat](FAST_DEVELOPMENT_PLAN.md):** batch pertama **Integrated** di `b5e84a8`, **belum Deployed atau Verified**.

| Tugas | PR | Keadaan |
|---|---|---|
| 1A Profil nama dan alamat usaha | #189 | Integrated |
| 2A Kontrak pengajuan, migration `0015`, dan formulir 37 pertanyaan | #187, #188 | Integrated |
| 2B API pengajuan dan integrasi CRM | #191 | Integrated, tinjauan independen GO |
| 2C Formulir dan status di portal | #190 | Integrated |
| 3B Saringan expertise dan wilayah tugas | #193 | Integrated |
| 2D Daftar pengajuan Tim Pusat | – | Menunggu Q-63 |
| 3A Peran Lead Consultant | – | Menunggu Q-60 |
| 1B Sakelar pendaftaran | – | Belum dimulai; pembukaannya menunggu Q-36 |

**Uji alur lengkap di browser lokal, 29 Desember 2026, `b5e84a8`, data fiktif:** kelima skenario lulus, dari profil member, pengajuan, CRM, dan pemilihan konsultan sampai batas akses dan layar 375 px. Pengajuan tetap tertutup di production, dan pendaftaran tetap tertutup.

**Temuan yang belum diperbaiki,** semuanya di portal member:

- **Sedang:** formulir pengajuan yang belum dikirim hilang tanpa peringatan bila halamannya ditinggalkan atau dibatalkan. Terkait Q-70.
- **Rendah:** menyimpan profil yang sudah lengkap tidak memberi tanda berhasil.
- **Rendah:** isian wajib di formulir tidak ditandai sebelum ditolak.
- **Rendah:** beranda portal belum punya tombol ke Pengajuan.

**Masih terbuka dari pekerjaan sebelumnya:**

- Sprint EOR-01 dan Dashboard-01 **belum Verified**: sisa [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md).
- [Early Operational Release](EARLY_OPERATIONAL_RELEASE.md): syaratnya tidak berubah dan belum terpenuhi.
- PR #183 (pembaruan minor dan patch) **HOLD**; PR #178 (TypeScript 7) ditunda.

## Fase

| Fase | Status |
|---|---|
| 0, 2A, 3 | Selesai. Phase 3: impor dan ekspor untuk pekerjaan belum diizinkan |
| 1, 2, 2B | Bagian yang dibutuhkan selesai; sisanya di [arsip](PROGRESS_ARCHIVE.md) |
| 4 Member, Klien, dan CRM | P4-01 sampai P4-07 Integrated; P4-08A dan P4-09 Deployed, belum Verified; P4-10 ditunda; P4-15 Integrated, tanpa member baru; P4-11, P4-12, dan P4-13 Deployed, belum Verified; pendaftaran tetap tertutup; P4-14 dipecah menjadi 2A sampai 2D; 2A, 2B, dan 2C Integrated |
| 6 Ruang Proyek | P6-01, P6-02, dan P6-03 Deployed, belum Verified. P6-04 menunggu Q-55; P6-05 menunggu Q-54 dan Q-60. TD-28 menahan pembukaan pendaftaran sampai diverifikasi di development |
| 5, 7 sampai 11 | Belum dimulai |
| R | Pemeriksaannya berlaku untuk EOR tanpa dikurangi; belum terpenuhi |

## Lingkungan

| Lingkungan | Commit | Keadaan |
|---|---|---|
| Development | `b8c1737` | Data fiktif. Migration sampai `0014`; `0015` belum dipasang. Dipasang 29 Desember 2026 |
| Production | `00db7b0` | **Deployed, belum Verified, belum Released, dan bukan EOR.** Dipasang pemilik proyek dari `main` 29 Desember 2026 pukul 21.45 WIB, [run 52544540820](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52544540820); isinya sama dengan `b8c1737`, tanpa migration baru. Batas rilis terbatas tetap berlaku sampai 25 Januari 2027 |

`DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` bernilai `false`. **Pemasangan production berikutnya: NO-GO** sampai [blocker rilis](SPRINT_DASHBOARD_01.md#blocker-rilis) terpenuhi dan ada izin tertulis baru.

## Insiden terbuka

| ID | Status | Hal | Menunggu |
|---|---|---|---|
| INC-01 Data production | **OPEN** sejak 26 Desember 2026 | Ada aktivitas tulis di production selama rilis terbatas, yang seharusnya kosong. Pelaku, izin, jenis data, metode, dan cakupannya **belum terbukti**. Terjadi sebelum pemasangan development `0e289db` | Verifikasi dan keputusan penahanan dari pemilik proyek. Sampai itu, tidak ada pemasangan, pemulihan, penghapusan, atau perubahan di production |

Bukti dan rincian INC-01 disimpan di luar repository.

## Tenggat dan keputusan yang ditunggu

- **25 Januari 2027:** rilis terbatas berakhir. Sebelum itu token development diganti dan token production diberi masa berlaku (TD-16).
- **Stakeholder:** penasihat hukum, Super Admin kedua, volume data awal, dan rancangan cadangan.
- Pertanyaan bisnis yang terbuka: [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md). Utang teknis: [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
