# Progress

Keadaan sekarang saja, paling banyak sekitar 5 KB. Diperbarui di akhir setiap sesi kerja. Histori, keputusan lama, dan buktinya ada di [PROGRESS_ARCHIVE](PROGRESS_ARCHIVE.md); dibaca hanya bila dibutuhkan. Arti status ada di [GIT_WORKFLOW bagian 8](../05-development/GIT_WORKFLOW.md#8-status-pekerjaan).

**Diperbarui:** 29 Desember 2026

## Fokus

**[Sprint Dashboard-01](SPRINT_DASHBOARD_01.md):** semua tugas, perbaikan, dan UIF-02 (PR #147) **Integrated** di `e73e1b1` dan **Deployed** di development. **Belum Verified:** U6, O1, dan sisa [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md) belum selesai. Isi yang sama sudah dipasang pemilik proyek di production sebagai `8b4188e`; lihat Lingkungan. Sprint berikutnya memakai sprint paralel; Member Management dan Project Management masih perencanaan.

**[Early Operational Release (EOR)](EARLY_OPERATIONAL_RELEASE.md):** siap teknis 7–8 Januari 2027; data asli 11–15 Januari 2027, sementara, sesudah semua syaratnya terpenuhi.

**[Sprint EOR-01](SPRINT_EOR_01.md):** **Deployed, belum Verified**: P4-08A, TD-08 beserta penutupan impor/ekspor, TD-18, dan P4-09 dengan migration `0010`. Bagian otomatis Batch UAT M1 lulus; sisanya masuk Batch UAT gabungan.

**Production Readiness Sprint:** perbaikan halaman kosong sesudah pergantian versi (PR-03) serta latihan backup, migration `0011`–`0014`, dan rollback (PR-04) sudah ditinjau dan Integrated (PR #174 dan #175). P4-14 belum dimulai.

**[Sprint LP-01](SPRINT_LP_01.md):** peningkatan landing page **selesai dan Integrated** di `3c81b3e` (PR #179, head `5ff88fe`): QA independen GO, UAT PASS, CI 3.233 test lulus sebelum digabung, dan CI sesudahnya lulus. **Belum Deployed, Verified, atau Released.** Yang belum diuji dicatat NOT TESTED di dokumen sprint. Angka, klaim, mitra, dan profil konsultan (Q-04) tetap hanya di mode demo.

**Kandidat rilis berikutnya** harus ditetapkan ulang dari `development` terbaru, karena isinya sudah berubah sejak `69d62b4`. Selesainya Sprint LP-01 tidak mengubah status rilis production atau kesiapan operasional.

**Test pergantian versi:** test pembanding cache lama yang kadang gagal sudah distabilkan di PR #181 (`2f8d4d4`). Yang berubah hanya test dan alat browsernya, bukan aplikasi.

**Dependency:** Hono 5.0.5 Integrated di `afb75d8` (PR #182), tinjauan independen GO. PR #177 (pembaruan minor dan patch) **HOLD**. PR #178 (TypeScript 7, versi mayor) tetap ditunda.

## Fase

| Fase | Status |
|---|---|
| 0, 2A, 3 | Selesai. Phase 3: impor dan ekspor untuk pekerjaan belum diizinkan |
| 1, 2, 2B | Bagian yang dibutuhkan selesai; sisanya di [arsip](PROGRESS_ARCHIVE.md) |
| 4 Member, Klien, dan CRM | P4-01 sampai P4-07 Integrated; P4-08A dan P4-09 Deployed, belum Verified; P4-10 ditunda; P4-15 Integrated, tanpa member baru; P4-11 dan P4-12 Integrated, belum dipasang; P4-13 Integrated di `df9f3df`, GO independen; P4-14 belum dimulai |
| 6 Ruang Proyek | Sebagian, di [Sprint Member dan Proyek](SPRINT_MEMBER_PROJECT.md): P4-11, P4-12, dan P6-01 sudah digabung dan belum dipasang. P6-02 Integrated di `5cab480` (PR #162 dan #163), belum dipasang. P6-03 Integrated di `f56f064` (PR #164). Revisi P4-12 Integrated di `bf627c2` (PR #167). TD-28 diperbaiki di `b8bdeb7` (PR #168) dan menahan pembukaan pendaftaran sampai diverifikasi di development |
| 5, 7 sampai 11 | Belum dimulai |
| R | Pemeriksaannya berlaku untuk EOR tanpa dikurangi; belum terpenuhi |

## Lingkungan

| Lingkungan | Commit | Keadaan |
|---|---|---|
| Development | `7cfa0ce` | Data fiktif. Migration sampai `0014`. Dipasang 28 Desember 2026. Memuat AUTH-01 dan AUTH-02; Authentication Delta UAT oleh Codex berjalan |
| Production | `8b4188e` | **Deployed, belum Verified, belum Released, dan bukan EOR.** Dipasang pemilik proyek dari `main` 27 Desember 2026 pukul 10.38 WIB, [run 52051707873](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52051707873), isinya sama dengan `e73e1b1`; tanpa migration baru; smoke test 8 dari 8. Batas rilis terbatas tetap berlaku sampai 25 Januari 2027: tanpa data asli |

`DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` bernilai `false`.

Rilis `8b4188e` memuat perbaikan TD-26 dan dipasang **sebelum semua syaratnya terpenuhi**. Yang masih terbuka dan [verifikasinya](SPRINT_DASHBOARD_01.md#verifikasi-production-8b4188e) tetap ditagih. Verifikasi `f9967f4` tidak pernah lengkap dan digantikan rilis ini. **Pemasangan production berikutnya: NO-GO** sampai [blocker rilis](SPRINT_DASHBOARD_01.md#blocker-rilis) terpenuhi.

## Insiden terbuka

| ID | Status | Hal | Menunggu |
|---|---|---|---|
| INC-01 Data production | **OPEN** sejak 26 Desember 2026 | Ada aktivitas tulis di production selama rilis terbatas, yang seharusnya kosong. Pelaku, izin, jenis data, metode, dan cakupannya **belum terbukti**. Terjadi sebelum pemasangan development `0e289db` | Verifikasi dan keputusan penahanan dari pemilik proyek. Sampai itu, tidak ada pemasangan, pemulihan, penghapusan, atau perubahan di production |

Bukti dan rincian INC-01 disimpan di luar repository.

## Tenggat dan keputusan yang ditunggu

- **25 Januari 2027:** rilis terbatas berakhir. Sebelum itu token development diganti dan token production diberi masa berlaku (TD-16).
- **Stakeholder:** penasihat hukum, Super Admin kedua, volume data awal, dan rancangan cadangan.
- Pertanyaan bisnis yang terbuka: [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md). Utang teknis: [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
