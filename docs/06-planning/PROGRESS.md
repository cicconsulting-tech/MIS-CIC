# Progress

Keadaan sekarang saja, paling banyak sekitar 5 KB. Diperbarui di akhir setiap sesi kerja. Histori, keputusan lama, dan buktinya ada di [PROGRESS_ARCHIVE](PROGRESS_ARCHIVE.md); dibaca hanya bila dibutuhkan. Arti status ada di [GIT_WORKFLOW bagian 8](../05-development/GIT_WORKFLOW.md#8-status-pekerjaan).

**Diperbarui:** 26 Desember 2026

## Fokus

**[Early Operational Release (EOR)](EARLY_OPERATIONAL_RELEASE.md):** siap teknis 7–8 Januari 2027; data asli 11–15 Januari 2027, sementara, sesudah semua syaratnya terpenuhi.

**[Sprint EOR-01](SPRINT_EOR_01.md):** **Deployed, belum Verified**: P4-08A, TD-08 beserta penutupan impor/ekspor, TD-18, dan P4-09 dengan migration `0010`. Bagian otomatis Batch UAT M1 lulus. **Berikutnya:** langkah pemilik di [Batch UAT M1](BATCH_UAT_M1.md): F2 sesudah tengah malam, HP sungguhan, 1.9, dan CPU.

## Fase

| Fase | Status |
|---|---|
| 0, 2A, 3 | Selesai. Phase 3: impor dan ekspor untuk pekerjaan belum diizinkan |
| 1, 2, 2B | Bagian yang dibutuhkan selesai; sisanya di [arsip](PROGRESS_ARCHIVE.md) |
| 4 Member, Klien, dan CRM | P4-01 sampai P4-07 Integrated; P4-08A dan P4-09 Deployed, belum Verified; P4-10 ditunda; P4-11 dan seterusnya belum dimulai |
| 5 sampai 11 | Belum dimulai. Delegasi klien tetap di Phase 6 |
| R | Pemeriksaannya berlaku untuk EOR tanpa dikurangi; belum terpenuhi |

## Lingkungan

| Lingkungan | Commit | Keadaan |
|---|---|---|
| Development | `0e289db` | Data fiktif. Migration sampai `0010`; smoke test 8 dari 8 |
| Production | `7d0b29c` | **Rilis terbatas** sampai 25 Januari 2027: halaman depan dan dashboard kosong untuk satu Super Admin. Terverifikasi 26 Desember 2026, **sebelum** insiden data di bawah |

`DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` bernilai `false`.

**Pemasangan production: NO-GO.** PR #126 sudah menggabungkan `development` (`0e289db`) ke `main` (`64a2441`) pada 26 Desember 2026, tetapi tidak dirilis. Isi `main` belum Verified, jadi penggabungan itu bukan izin rilis. Syaratnya tetap: Sprint EOR-01 Verified, insiden di bawah ditutup, semua syarat EOR terpenuhi, dan izin tertulis.

## Insiden terbuka

| ID | Status | Hal | Menunggu |
|---|---|---|---|
| INC-01 Data production | **OPEN** sejak 26 Desember 2026 | Ada aktivitas tulis di production selama rilis terbatas, yang seharusnya kosong. Pelaku, izin, jenis data, metode, dan cakupannya **belum terbukti**. Terjadi sebelum pemasangan development `0e289db` | Verifikasi dan keputusan penahanan dari pemilik proyek. Sampai itu, tidak ada pemasangan, pemulihan, penghapusan, atau perubahan di production |

Bukti dan rincian INC-01 disimpan di luar repository.

## Tenggat dan keputusan yang ditunggu

- **25 Januari 2027:** rilis terbatas berakhir. Sebelum itu token development diganti dan token production diberi masa berlaku (TD-16).
- **Stakeholder:** penasihat hukum, Super Admin kedua, volume data awal, dan rancangan cadangan.
- Pertanyaan bisnis yang terbuka: [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md). Utang teknis: [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
