# Progress

Keadaan sekarang saja, paling banyak sekitar 5 KB. Diperbarui saat milestone ditutup. Histori, keputusan lama, dan buktinya ada di [PROGRESS_ARCHIVE](PROGRESS_ARCHIVE.md); dibaca hanya bila dibutuhkan. Arti status ada di [GIT_WORKFLOW bagian 8](../05-development/GIT_WORKFLOW.md#8-status-pekerjaan).

**Diperbarui:** 3 Januari 2027

## Fokus

**Feedback stakeholder 2 Januari 2027.** Target: Sprint A dan B bisa digunakan di development, lalu satu UAT terintegrasi. Urutan penggabungan: #261 → #264 → #266 → A3, A4, A5 → Sprint C. `main` tidak dibawa ke `development`.

| Sprint | Keadaan |
|---|---|
| [A Business Foundation](SPRINT_A_BUSINESS_FOUNDATION.md) | A1 di #264 dan A2 di #266 (draft), menunggu #261 digabung lebih dulu. A3, A4, dan A5 belum dimulai; isi tahap A5 menunggu Q-81 |
| B UI/UX | #267 (administrasi) dan #268 (portal Member) Integrated, belum dicoba di development. Dianggap selesai untuk sementara |
| [C Member, CRM, dan Proyek](FEEDBACK_IMPACT_2027_01_02.md#4-sprint) | Rencana disetujui; implementasi menunggu A1 dan A2 terintegrasi. C5 menunggu T3, T5b, dan Q-89 |

Q-81, Q-83, Q-84, dan Q-87 sampai Q-91 memakai jawaban **provisional**, bukan keputusan stakeholder.

**Peluncuran operasional production.** Isinya di [keputusan 31 Desember 2026](EARLY_OPERATIONAL_RELEASE.md#keputusan-peluncuran-operasional-31-desember-2026). Production sekarang `654e1e2`, development `0c49fcf`. **Sejak 2 Januari 2027 production dirilis per milestone** ([irama rilis](../04-infrastructure/DEPLOYMENT_STRATEGY.md#irama-rilis-keputusan-2-januari-2027)); berikutnya Sprint A, B, dan C tanpa penjadwalan lanjutan, dengan izin tertulis tersendiri. Persiapan rilis `baf49f9` ditutup tanpa pemasangan, dan alatnya disimpan. TD-35 sudah di `development` (#244) dan terbukti pada rilis production berikutnya.

**Migrasi akun.** Repository pindah ke `cicconsulting-tech/MIS-CIC` dan pemasangan development sesudahnya lulus. Menurut pemilik proyek, akun baru sudah memegang akses tertinggi di Cloudflare dan di kedua project Google Cloud; resource, domain, dan kredensial login tidak berubah, dan akses lama masih ada. Token pemasangan tingkat akun (#209) terbukti di development, dan secret lama production di GitHub sudah dihapus. **Sisanya:** pembuktian token production pada rilis milestone, lalu pencabutan akses lama atas izin tertulis.

**[Rencana pengembangan cepat](FAST_DEVELOPMENT_PLAN.md):** batch pertama dan perbaikan portalnya **Deployed** di development `9e88d5e`, **belum Verified**. Skenarionya di [UAT Portal Member](BATCH_UAT_PORTAL_MEMBER.md).

| Tugas | PR | Keadaan |
|---|---|---|
| 1A Profil nama dan alamat usaha | #189 | Deployed |
| 2A Kontrak pengajuan, migration `0015`, dan formulir 37 pertanyaan | #187, #188 | Deployed |
| 2B API pengajuan dan integrasi CRM | #191 | Deployed |
| 2C Formulir dan status di portal, lima langkah | #190, #196, #197 | Deployed, tinjauan #197 GO |
| 3B Saringan expertise dan wilayah tugas | #193 | Deployed |
| LP-02A Direktori konsultan di landing, **data demo** | #195, #198 | Deployed hanya di development, tinjauan #198 GO |
| LP-05 Direktori konsultan terbit otomatis dari database (Q-04) | #240 | Deployed di development, tinjauan independen GO. Gerbang tertutup di development dan production |
| LP-06 Spesialisasi, Bidang Industri, pembatas laju, dan simpanan direktori | #241 | **Selesai, Integrated** di `af16554`, tinjauan keamanan independen GO. Deployed di development; TD-36 **ditutup** 1 Januari 2027, semua ujinya PASS di Cloudflare. Pembukaan production menunggu [syaratnya](../01-architecture/CONSULTANT_MODULE_DESIGN.md#syarat-membuka-direktori-di-production) |
| 2D-1 Daftar pengajuan Tim Pusat, hanya baca dan tanpa jawaban formulir, migration `0016` | #250 | Menunggu tinjauan ulang. Sementara hanya Super Admin dan Operasional |
| 2D-2 Membaca jawaban dan mengubah status pengajuan | – | Menunggu Q-63 |
| 3A Peran Lead Consultant | – | Menunggu Q-60 |
| 1B Sakelar pendaftaran | – | Belum dimulai; pembukaannya menunggu Q-36 |

**Smoke test `9e88d5e`, 30 Desember 2026:** landing, peta, ranking, kartu, dan filter lulus di development, di desktop dan HP. Alur member sampai CRM lulus **hanya di komputer lokal** dengan akun contoh; di development belum dijalankan, karena belum dipastikan ada akun uji Member. Pengajuan tetap tertutup di production, dan pendaftaran tetap tertutup di semua lingkungan.

Empat temuan portal dari uji 29 Desember sudah diperbaiki di #196. Temuan dari tinjauan #197 dan #198 dicatat di TD-33 dan TD-34; perbedaan dari gambar desain di Q-75.

**Masih terbuka dari pekerjaan sebelumnya:**

- Sprint EOR-01 dan Dashboard-01 **belum Verified**: sisa [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md).
- [Early Operational Release](EARLY_OPERATIONAL_RELEASE.md): syaratnya tidak berubah dan belum terpenuhi.
- PR #183 (pembaruan minor dan patch) **HOLD**; PR #178 (TypeScript 7) ditunda.

## Fase

| Fase | Status |
|---|---|
| 0, 2A, 3 | Selesai. Phase 3: impor dan ekspor untuk pekerjaan belum diizinkan |
| 1, 2, 2B | Bagian yang dibutuhkan selesai; sisanya di [arsip](PROGRESS_ARCHIVE.md) |
| 4 Member, Klien, dan CRM | P4-01 sampai P4-07 Integrated; P4-08A dan P4-09 Deployed, belum Verified; P4-10 ditunda; P4-15 Integrated, tanpa member baru; P4-11, P4-12, dan P4-13 Deployed, belum Verified; pendaftaran tetap tertutup; P4-14 dipecah menjadi 2A sampai 2D; 2A, 2B, dan 2C Deployed, belum Verified |
| 6 Ruang Proyek | P6-01, P6-02, dan P6-03 Deployed, belum Verified. P6-04 menunggu Q-55; P6-05 menunggu Q-54 dan Q-60. TD-28 menahan pembukaan pendaftaran sampai diverifikasi di development |
| 5, 7 sampai 11 | Belum dimulai |
| R | Pemeriksaannya berlaku untuk EOR tanpa dikurangi; belum terpenuhi |

## Lingkungan

| Lingkungan | Commit | Keadaan |
|---|---|---|
| Development | `0c49fcf` | Data uji. Migration sampai `0016`. Dipasang 2 Januari 2027 |
| Production | `654e1e2` | **Deployed, belum Verified, belum Released, dan bukan EOR.** Dipasang dari `main` 31 Desember 2026 pukul 10.44 WIB, [run 52895904446](https://github.com/cicconsulting-tech/MIS-CIC/actions/runs/52895904446), tanpa migration baru. Batas rilis terbatas tetap berlaku sampai 25 Januari 2027 |

`DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` bernilai `false`. **Pemasangan production berikutnya: NO-GO** sampai [blocker rilis](SPRINT_DASHBOARD_01.md#blocker-rilis) terpenuhi dan ada izin tertulis baru.

## Insiden terbuka

| ID | Status | Hal | Menunggu |
|---|---|---|---|
| INC-01 Data production | **OPEN** sejak 26 Desember 2026 | Ada aktivitas tulis di production selama rilis terbatas, yang seharusnya kosong. Pelaku, izin, jenis data, metode, dan cakupannya **belum terbukti**. Terjadi sebelum pemasangan development `0e289db` | Verifikasi dan keputusan penahanan dari pemilik proyek. Sampai itu, tidak ada pemasangan, pemulihan, penghapusan, atau perubahan di production |

Bukti dan rincian INC-01 disimpan di luar repository.

## Keamanan yang tidak menunggu rilis

| Pekerjaan | Keadaan | Paling lambat |
|---|---|---|
| Cadangan rutin terenkripsi, mingguan (E10) | Alatnya siap dan sudah ditinjau. Cadangan terakhir 31 Desember 2026; pemulihan di komputer kedua belum dibuktikan | 7 Januari 2027 |
| INC-01 | Sisa bukti dan jawaban di catatan privat | 25 Januari 2027, sebelum metrik D1 kedaluwarsa |
| Token Cloudflare lama | Tidak dipakai workflow mana pun di `main`. Pencabutan menunggu izin tertulis | 25 Januari 2027 |
| Token production tanpa masa berlaku (TD-16) | Terbuka | 25 Januari 2027 |

## Tenggat dan keputusan yang ditunggu

- **25 Januari 2027:** rilis terbatas berakhir. Bila rilis milestone belum selesai, pemilik proyek memutuskan perpanjangan atau penutupan akses sebelum tanggal ini. Sebelum itu token development diganti dan token production diberi masa berlaku (TD-16).
- **Stakeholder:** penasihat hukum, Super Admin kedua, volume data awal, dan rancangan cadangan.
- Pertanyaan bisnis yang terbuka: [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md). Utang teknis: [TECHNICAL_DEBT](TECHNICAL_DEBT.md).
