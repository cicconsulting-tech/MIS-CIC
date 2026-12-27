# Progress

Keadaan sekarang saja, paling banyak sekitar 5 KB. Diperbarui di akhir setiap sesi kerja. Histori, keputusan lama, dan buktinya ada di [PROGRESS_ARCHIVE](PROGRESS_ARCHIVE.md); dibaca hanya bila dibutuhkan. Arti status ada di [GIT_WORKFLOW bagian 8](../05-development/GIT_WORKFLOW.md#8-status-pekerjaan).

**Diperbarui:** 27 Desember 2026

## Fokus

**[Sprint Dashboard-01](SPRINT_DASHBOARD_01.md):** semua tugas dan perbaikannya (PR #142, #143, dan #144) **Integrated** di `5d8ff6a` dengan CI hijau. Semua tinjauannya GO, termasuk TD-26, dan regresi penuh lulus. [Langkah berikutnya](SPRINT_DASHBOARD_01.md#akhir-sprint): runner UAT disesuaikan, satu pemasangan development atas persetujuan pemilik proyek, dan [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md). GO yang sudah ada berlaku untuk ruang lingkup kode, bukan kesiapan rilis. `main` (`d01083b`) belum memuat perbaikan H1 dan TD-26, jadi **bukan kandidat rilis**. Sprint berikutnya memakai sprint paralel; Member Management belum dimulai.

**[Early Operational Release (EOR)](EARLY_OPERATIONAL_RELEASE.md):** siap teknis 7–8 Januari 2027; data asli 11–15 Januari 2027, sementara, sesudah semua syaratnya terpenuhi.

**[Sprint EOR-01](SPRINT_EOR_01.md):** **Deployed, belum Verified**: P4-08A, TD-08 beserta penutupan impor/ekspor, TD-18, dan P4-09 dengan migration `0010`. Bagian otomatis Batch UAT M1 lulus; sisanya masuk Batch UAT gabungan.

## Fase

| Fase | Status |
|---|---|
| 0, 2A, 3 | Selesai. Phase 3: impor dan ekspor untuk pekerjaan belum diizinkan |
| 1, 2, 2B | Bagian yang dibutuhkan selesai; sisanya di [arsip](PROGRESS_ARCHIVE.md) |
| 4 Member, Klien, dan CRM | P4-01 sampai P4-07 Integrated; P4-08A dan P4-09 Deployed, belum Verified; P4-10 ditunda; P4-15 Integrated, tanpa member baru; P4-11 sampai P4-14 belum dimulai |
| 5 sampai 11 | Belum dimulai. Delegasi klien tetap di Phase 6 |
| R | Pemeriksaannya berlaku untuk EOR tanpa dikurangi; belum terpenuhi |

## Lingkungan

| Lingkungan | Commit | Keadaan |
|---|---|---|
| Development | `097bb7d` | Data fiktif. Migration sampai `0010`. Batch UAT M1 dijalankan di `0e289db`; PR #128, #129, dan #131 sampai #133 sesudahnya belum diuji di sana |
| Production | `f9967f4` | **Rilis terbatas** sampai 25 Januari 2027: halaman depan dan dashboard kosong untuk satu Super Admin. Dirilis dari `main` 26 Desember 2026 pukul 22.45 WIB; langkah migration, pemasangan, dan smoke test-nya berhasil. Verifikasi rilis terbatas yang tercatat masih untuk `7d0b29c` |

`DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` bernilai `false`.

Rilis `f9967f4` dilakukan pemilik proyek, dikonfirmasi 27 Desember 2026. **[Verifikasinya](SPRINT_DASHBOARD_01.md#verifikasi-production-f9967f4) belum lengkap, jadi bukan GO** dan belum berstatus Released. **Pemasangan production berikutnya: NO-GO.** Syaratnya ada di [blocker rilis](SPRINT_DASHBOARD_01.md#blocker-rilis).

## Insiden terbuka

| ID | Status | Hal | Menunggu |
|---|---|---|---|
| INC-01 Data production | **OPEN** sejak 26 Desember 2026 | Ada aktivitas tulis di production selama rilis terbatas, yang seharusnya kosong. Pelaku, izin, jenis data, metode, dan cakupannya **belum terbukti**. Terjadi sebelum pemasangan development `0e289db` | Verifikasi dan keputusan penahanan dari pemilik proyek. Sampai itu, tidak ada pemasangan, pemulihan, penghapusan, atau perubahan di production |

Bukti dan rincian INC-01 disimpan di luar repository.

## Tenggat dan keputusan yang ditunggu

- **25 Januari 2027:** rilis terbatas berakhir. Sebelum itu token development diganti dan token production diberi masa berlaku (TD-16).
- **Stakeholder:** penasihat hukum, Super Admin kedua, volume data awal, dan rancangan cadangan.
- Pertanyaan bisnis yang terbuka: [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md). Utang teknis: [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
