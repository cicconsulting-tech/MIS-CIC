# Sprint Member dan Proyek

**Status: usulan, 27 Desember 2026. Belum disetujui; tidak ada kode yang boleh ditulis.** Bentuknya mengikuti [GIT_WORKFLOW bagian 9](../05-development/GIT_WORKFLOW.md#sebelum-sprint-dimulai), dan alasannya di [CLIENT_JOURNEY_GAP](../00-discovery/CLIENT_JOURNEY_GAP.md).

**Tujuan:** calon klien bisa mendaftar sendiri, dan Tim Pusat bisa membentuk tim proyek dengan akses data klien yang dibatasi.

**Butuh persetujuan khusus:** sprint ini mengerjakan Phase 4 dan sebagian Phase 6 bersamaan, sebelum Phase 5. [CLAUDE.md](../../CLAUDE.md) menetapkan satu fase pada satu waktu. Proyek minimal tidak memakai file, email, atau notifikasi, jadi Phase 5 tidak menahannya.

## 1. Pembagian kerja

| Tugas | Penulis | Peninjau | Branch | Risiko |
|---|---|---|---|---|
| P4-11 Pintu masuk member | Codex | Claude | `feature/member-login` | Tinggi |
| P4-12 Pendaftaran member | Codex | Claude | `feature/member-registration` | Tinggi |
| P4-13 Database Member | Codex | Claude | `feature/member-database` | Tinggi |
| P6-01 Proyek dan anggota | Claude | Codex | `feature/project-foundation` | Tinggi |
| P6-02 Delegasi data klien | Claude | Codex | `feature/project-delegation` | Tinggi |
| P6-03 Proyek Saya untuk konsultan | Claude | Codex | `feature/project-consultant-view` | Tinggi |

Codex mendapat Member karena persiapannya sudah ia kerjakan. Claude mendapat Proyek karena delegasi memakai kelompok data klien yang ia bangun, dan tetap menjadi integrator akhir.

**Tidak termasuk:** P4-14 dan tabel `programs`; penugasan, kiriman hasil, dan QA (Phase 7); papan tugas, dokumen, notulensi, nilai kontrak, penghasilan, notifikasi, dan email; mengubah tahap CRM secara otomatis.

## 2. Pembagian file

| Area | Pemilik |
|---|---|
| `modules/identity`, `platform/http/authenticate.ts`, `session/`, `features/login`, `features/portal`, `features/member-*`, `features/members` | Codex |
| Bagian member di `modules/clients` (berkas baru saja) | Codex |
| `modules/projects`, `modules/client-access`, `features/projects` | Claude |
| Berkas `modules/clients` yang sudah ada | Claude |
| `database/migrations/0011_members.sql` | Codex |
| `database/migrations/0012_projects.sql` | Claude |

**File bersama,** masing-masing diubah satu pihak pada satu waktu:

| File | Aturan |
|---|---|
| `packages/contracts/src/permissions.ts` dan `index.ts`, daftar jenis audit | Satu PR pembuka oleh Claude, berisi kontrak kedua fitur sesudah disetujui |
| `app.ts`, `composition-root.ts`, `routes.tsx`, `navigation.ts`, `access.integration.test.ts` | Diubah di commit terakhir setiap PR. Yang digabung kedua mengambil `development` terbaru dulu |
| `AppLayout.tsx`, `DashboardLayout`, `package.json`, `pnpm-lock.yaml` | Tidak diubah |
| Dokumen sprint, PROGRESS, roadmap | Claude |

**Urutan penggabungan:** PR kontrak → P4-11 dan P6-01, mana yang lebih dulu GO → P4-12 dan P6-02 → P4-13 dan P6-03. `0011` dan `0012` tidak saling bergantung. `0012` tidak dipasang ke lingkungan mana pun sebelum `0011`. Rancangan lama memakai `0012` untuk pengajuan; pengajuan kini memakai `0013`.

## 3. Skema database

**`0011_members.sql`**, menurut [DRAFT_SQL_SCHEMA bagian 4](../02-database/DRAFT_SQL_SCHEMA.md):

- `members`, tanpa `logo_file_id` sampai Phase 5. Satu akun satu profil. Nama, email, dan WA tetap di `users`.
- `consent_records`: tujuan, versi teks, waktu setuju, dan waktu ditarik. Tanpa `client_id`, karena pengajuan tanpa akun tidak ada (Q-07).
- Sakelar pendaftaran, bawaan **tertutup**, dengan versi dan pengubah terakhir.
- Peran Member dan izin di bagian 5.

**`0012_projects.sql`**, menurut DRAFT_SQL_SCHEMA bagian 4 dan 7:

| Tabel | Perbedaan dari rancangan |
|---|---|
| `projects` | Tanpa `drive_folder_id`. Ditambah `status_reason`. `idempotency_key` unik per pembuat |
| `project_members` | Sama. Satu ketua aktif dan satu keanggotaan aktif per orang, dijaga index unik |
| `client_delegations` | Sama; `project_id` wajib (ADR-0007) |
| `client_delegation_groups` | `field_group` memakai nama kelompok di kode: `identity`, `business`, `staffing`, `operations`, `performance` |

- Kode `CIC-PRJ-TAHUN-NOMOR` lewat `number_sequences`, dengan tahun WIB.
- Trigger menolak: mengubah kode, klien, dan pembuat; menghapus baris; serta menambah anggota atau delegasi di proyek yang sudah ditutup.
- Menutup proyek, mengeluarkan anggota, dan mencabut delegasinya berada di satu batch.
- Program tidak disimpan di proyek; nanti diturunkan dari penugasan (ADR-0007).

## 4. Kontrak API

Semua di bawah `/api/v1`, wajib `X-Expected-Actor` kecuali disebut, dan memakai urutan galat yang ada: 401, 403, 409, 400. Penulisan memakai `version`; pembuatan memakai `requestId`.

**Member (Codex)**

| Endpoint | Izin | Isi |
|---|---|---|
| `GET /auth/google/start?door=member` | Publik | Pintu diikat ke tantangan OAuth. Salah pintu ditolak dengan arahan |
| `GET /public/registration` | Publik | Buka atau tutup, dan versi teks persetujuan |
| `POST /public/members` | Bukti Google sementara, Turnstile | Nama, WA, kota, kecamatan, usaha, jenis bisnis, alamat opsional, persetujuan. Email dari server. 201; batas kirim 429 |
| `GET /members` | `members.read` | `page`, `pageSize`, `q`, `province`, `status`. Kolom menurut izin |
| `POST /members/{id}/disable`, `/enable` | `members.manage` | Menonaktifkan mengakhiri semua sesinya |
| `GET`, `PUT /admin/registration` | `registration.manage` | Sakelar, dengan audit |

`/public/*` tanpa penanda pembuka layar, karena belum ada akun. Itu menambah daftar pengecualian isolasi akun, jadi **perlu persetujuan pemilik proyek**.

**Proyek (Claude)**

| Endpoint | Izin | Isi |
|---|---|---|
| `GET /projects` | `projects.read` | `page`, `pageSize`, `q`, `status`, `clientId`. Cakupan `assigned` hanya proyek yang diikuti |
| `POST /projects` | `projects.manage` | `clientId`, `name`, `startsOn?`, `targetEndsOn?`, `leadUserId`, `picUserId`, `members[]`. 201 `{ id, code }` |
| `GET /projects/form-options`, `/member-options?q=` | `projects.manage` | Klien, PIC, dan konsultan yang bersedia; tanpa kontak |
| `GET /projects/{id}` | `projects.read` | Ringkasan, anggota, dan tindakan yang boleh. Bukan anggota: 404 |
| `PATCH /projects/{id}` | Pengelola atau PIC proyek | Nama dan tanggal |
| `POST /projects/{id}/status` | Pengelola atau PIC proyek | `status`, `reason?` |
| `POST /projects/{id}/members`, `/members/{memberId}/remove`, `/lead` | Pengelola atau PIC proyek | Tambah, keluarkan, ganti ketua |
| `PUT /projects/{id}/members/{memberId}/delegation` | `clients.delegate` | `groups[]`; kosong berarti dicabut |
| `GET /projects/{id}/client` | Anggota dengan delegasi aktif | Nama usaha, bidang, dan hanya kelompok yang dicentang. Dicatat di Riwayat Aktivitas |

**Perpindahan status proyek:** Persiapan → Berjalan atau Dibatalkan; Berjalan ↔ Ditunda; Berjalan atau Ditunda → Selesai atau Dibatalkan. Ditunda dan Dibatalkan wajib beralasan. Selesai dan Dibatalkan adalah akhir.

## 5. Matriks izin

Izin yang tidak disebut berarti ditolak. Baris Member mengikuti [PHASE_4_PLAN 2B](PHASE_4_PLAN.md); baris Proyek adalah usulan dari [AUTHORIZATION_MATRIX](../03-security/AUTHORIZATION_MATRIX.md).

| Izin | Super Admin | Manajemen | Operasional | QA | Marketing | Konsultan | Member |
|---|---|---|---|---|---|---|---|
| `members.read` | all | all | all | – | all, kolom terbatas | – | – |
| `members.contact.read` | all | all | all | – | – | – | – |
| `members.manage` | all | – | all | – | – | – | – |
| `registration.manage` (baru) | all | – | – | – | – | – | – |
| `portal.profile` | – | – | – | – | – | – | own |
| `projects.read` | all | all | all | assigned | all | assigned | – |
| `projects.manage` | all | – (Q-49) | all | – | – | – | – |
| `clients.delegate` | all | – (Q-49) | all | – | – | – | – |

| Di dalam proyek | Ketua | PIC Pusat | Konsultan | QA proyek |
|---|---|---|---|---|
| Membuka proyek dan daftar anggota | ya | ya | ya | ya |
| Mengubah data, anggota, dan status | – | ya | – | – |
| Memberi delegasi | – | menurut izin sistemnya | – | – |
| Membuka data klien | menurut delegasi | menurut izin sistemnya | menurut delegasi | menurut izin sistemnya |

**Jaminan yang selalu diuji:** konsultan tetap 403 di `/clients` dan `/crm`; member 403 di semua route internal, termasuk `/projects`; keuangan klien tidak pernah bisa didelegasikan di sprint ini; dan akses berhenti pada permintaan berikutnya sesudah dicabut, dikeluarkan, atau proyek ditutup.

## 6. Acceptance criteria dan UAT

| # | Kriteria | UAT |
|---|---|---|
| M1 | Akun yang salah pintu ditolak dengan arahan; mengganti pintu di tengah login ditolak | V1 |
| M2 | Pendaftaran tertutup bawaannya. Kirim dua kali menghasilkan satu akun; tanpa persetujuan tidak ada yang tersimpan | V2 |
| M3 | Marketing tidak menerima email, kecamatan, dan alamat, juga lewat pencarian dan jumlah | V3 |
| M4 | Menonaktifkan member langsung mengakhiri semua sesinya | V4 |
| P1 | 50 proyek yang dibuat bersamaan punya kode berurutan tanpa celah; kirim ulang tidak membuat proyek kedua | Test |
| P2 | Selalu tepat satu ketua aktif; konsultan tidak bersedia tidak bisa dipilih, dan yang sudah bekerja tetap tampil (BR-06) | V5 |
| P3 | Konsultan hanya melihat proyeknya dan kelompok data yang dicentang; lainnya 404 atau tidak ada di jawaban | V6 |
| P4 | Mencabut delegasi, mengeluarkan anggota, atau menutup proyek langsung menghentikan akses | V7 |
| P5 | Membuat atau menutup proyek tidak mengubah tahap CRM | V8 |
| U1 | Kedua fitur rapi di 375 dan 1280 px, dan isolasi akun berlaku | V9 |

Daftar Batch UAT dibuat saat sprint disetujui. Regresi penuh, satu pemasangan development, dan UAT dijalankan sekali di akhir.

## 7. Keputusan yang dibutuhkan

| Keputusan | Menahan |
|---|---|
| Menjalankan Phase 4 dan sebagian Phase 6 bersamaan | Sprint |
| Pembagian kerja, file, dan nomor migration di atas | Sprint |
| Q-08, Q-20, Q-29, dan Q-47 sampai Q-52 di [OPEN_QUESTIONS](../00-discovery/OPEN_QUESTIONS.md) | Proyek |
| Pengecualian isolasi akun untuk `/public/*`, siapa yang memegang sakelar pendaftaran, dan masa sesi member (Q-11) | Member |
| Batas kirim pendaftaran, Q-53 | P4-12 |
| Teks persetujuan (Q-36) dan dua kunci Turnstile | **Membuka** pendaftaran, bukan membuatnya |
