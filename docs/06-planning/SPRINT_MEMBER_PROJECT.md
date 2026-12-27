# Sprint Member dan Proyek

**Status: usulan yang diperbarui 27 Desember 2026.** Arah arsitektur, pembagian kerja, dan sebagian besar keputusannya disetujui. **Aba-aba mulai implementasi belum diberikan.** Yang bisa dimulai lebih dulu dipisahkan di bagian 1A. Bentuknya mengikuti [GIT_WORKFLOW bagian 9](../05-development/GIT_WORKFLOW.md#sebelum-sprint-dimulai), dan alasannya di [CLIENT_JOURNEY_GAP](../00-discovery/CLIENT_JOURNEY_GAP.md).

**Tujuan:** calon klien bisa mendaftar sendiri, dan Tim Pusat bisa membentuk tim proyek dengan akses data klien yang dibatasi.

**Pengecualian yang disetujui pemilik proyek, 27 Desember 2026:** sprint ini mengerjakan Phase 4 dan sebagian Phase 6 bersamaan, sebelum Phase 5. [CLAUDE.md](../../CLAUDE.md) menetapkan satu fase pada satu waktu. Proyek minimal tidak memakai file, email, atau notifikasi, jadi Phase 5 tidak menahannya.

## 1. Pembagian kerja

| Tugas | Penulis | Peninjau | Branch | Risiko |
|---|---|---|---|---|
| P4-11 Pintu masuk member | Codex | Claude | `feature/member-login` | Tinggi |
| P4-12 Pendaftaran member | Codex | Claude | `feature/member-registration` | Tinggi |
| P4-13 Database Member | Codex | Claude | `feature/member-database` | Tinggi |
| P6-01 Proyek pra-assessment dan anggota | Claude | Codex | `feature/project-foundation` | Tinggi |
| P6-02 Delegasi data klien | Claude | Codex | `feature/project-delegation` | Tinggi |
| P6-03 Proyek Saya untuk konsultan | Claude | Codex | `feature/project-consultant-view` | Tinggi |
| P6-04 Proyek pendampingan | Claude | Codex | `feature/project-engagement` | Tinggi |
| P6-05 PIC dan Supervising Lead | Claude | Codex | `feature/project-central-roles` | Tinggi |

Codex mendapat Member karena persiapannya sudah ia kerjakan. Claude mendapat Proyek karena delegasi memakai kelompok data klien yang ia bangun, dan tetap menjadi integrator akhir.

**Tidak termasuk:** P4-14 dan tabel `programs`; jadwal rapat manual, worksheet, laporan, keputusan visit, serta proposal dan scope; penugasan, kiriman hasil, dan QA (Phase 7); papan tugas, dokumen, notulensi, nilai kontrak, penghasilan, notifikasi, dan email; mengubah tahap CRM secara otomatis.

## 1A. Yang bisa dimulai tanpa menunggu keputusan owner

| Tugas | Bisa dimulai | Yang ditahan, dan sikap sementaranya |
|---|---|---|
| PR kontrak bersama | Ya | Hanya memuat yang sudah diputuskan |
| P4-11 Pintu masuk member | Ya | – |
| P4-12 Pendaftaran member | Ya | **Membuka** pendaftaran: teks persetujuan (Q-36) dan kunci Turnstile |
| P4-13 Database Member | Ya | – |
| P6-01 Proyek pra-assessment | Ya, dengan peran ketua, konsultan, dan QA | Proyek dikelola pemegang `projects.manage` saja. PIC belum ada |
| P6-02 Delegasi | Ya | – |
| P6-03 Proyek Saya | Ya | Q-57: tanpa delegasi, yang tampil hanya kode, nama proyek, tim, dan tanggal |
| P6-04 Proyek pendampingan | **Tidak** | Q-55: isi syarat administrasi. Server menolak jenis `engagement` sampai tugas ini digabung |
| P6-05 PIC dan Supervising Lead | **Tidak** | Q-54 |

Tidak satu pun yang ditahan mengharuskan pekerjaan sebelumnya dibongkar: peran baru adalah baris baru di `project_roles`, dan kolom untuk pendampingan sudah ada di `0012`. Apakah ketua boleh merangkap pelaksana (Q-58) baru berpengaruh saat penugasan dibuat di Phase 7.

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

**Urutan penggabungan:** PR kontrak → P4-11 dan P6-01, mana yang lebih dulu GO → P4-12 dan P6-02 → P4-13 dan P6-03. P6-04 dan P6-05 menyusul sesudah keputusannya ada, dan tidak menahan akhir sprint. `0011` dan `0012` tidak saling bergantung. `0012` tidak dipasang ke lingkungan mana pun sebelum `0011`. Rancangan lama memakai `0012` untuk pengajuan; pengajuan kini memakai `0013`.

## 3. Skema database

**`0011_members.sql`**, menurut [DRAFT_SQL_SCHEMA bagian 4](../02-database/DRAFT_SQL_SCHEMA.md):

- `members`, tanpa `logo_file_id` sampai Phase 5. Satu akun satu profil. Nama, email, dan WA tetap di `users`.
- `consent_records`: tujuan, versi teks, waktu setuju, dan waktu ditarik. Tanpa `client_id`, karena pengajuan tanpa akun tidak ada (Q-07).
- Sakelar pendaftaran, bawaan **tertutup**, dengan versi dan pengubah terakhir.
- `member_onboarding`, satu baris per akun Google yang belum terdaftar: hash ID Google, hash token, email, waktu berakhir, waktu dipakai, dan jumlah percobaan pada hari WIB itu. Token berlaku 10 menit dan sekali pakai. Email dikosongkan sesudah dipakai atau berakhir, dan baris lama dihapus saat ada penulisan baru, tanpa pekerjaan terjadwal.
- Peran Member dan izin di bagian 5.

**`0012_projects.sql`**, menurut DRAFT_SQL_SCHEMA bagian 4 dan 7:

| Tabel | Perbedaan dari rancangan |
|---|---|
| `projects` | Tanpa `drive_folder_id`. Ditambah `type` (`assessment` atau `engagement`), `origin_project_id`, `status_reason`, serta `admin_confirmed_by`, `admin_confirmed_at`, `admin_note`, dan `admin_evidence_ref`, semuanya boleh kosong. `idempotency_key` unik per pembuat |
| `project_roles` | **Baru.** Daftar kunci dan nama peran proyek, dirujuk `project_members`. Diisi `lead`, `consultant`, dan `qa`; peran lain menunggu Q-54. Tanpa ini, menambah satu peran berarti membangun ulang tabel di SQLite. Hak setiap peran tetap di kode |
| `project_members` | `project_role` merujuk `project_roles`. Satu ketua aktif, dan satu keanggotaan aktif per orang, dijaga index unik |
| `client_delegations` | `project_id` wajib (ADR-0007). Ditambah `grant_reason`, wajib diisi |
| `client_delegation_groups` | `field_group` memakai nama kelompok di kode: `identity`, `business`, `staffing`, `operations`, `performance`. `financial` ditolak database |
| `client_access_days` | **Baru.** Unik per orang, proyek, klien, kelompok, dan hari WIB. Baris baru dan catatan auditnya ditulis dalam satu batch, jadi dua pembukaan bersamaan tetap menghasilkan satu catatan (Q-52) |

- Kode `CIC-PRJ-TAHUN-NOMOR` lewat `number_sequences`, dengan tahun WIB.
- Trigger menolak: mengubah kode, jenis, klien, asal, dan pembuat; proyek `engagement` tanpa konfirmasi administrasi; asal dari klien lain atau yang bukan `assessment`; menghapus baris; serta menambah anggota atau delegasi di proyek yang sudah ditutup.
- Menutup proyek, mengeluarkan anggota, dan mencabut delegasinya berada di satu batch.
- Jenis proyek bukan program. IBC atau Pre-Assessment tetap diturunkan dari penugasan nanti (ADR-0007).

## 4. Kontrak API

Semua di bawah `/api/v1`, wajib `X-Expected-Actor` kecuali disebut, dan memakai urutan galat yang ada: 401, 403, 409, 400. Penulisan memakai `version`; pembuatan memakai `requestId`.

**Member (Codex)**

| Endpoint | Izin | Isi |
|---|---|---|
| `GET /auth/google/start?door=member` | Publik | Pintu diikat ke tantangan OAuth, bersama `state`, `nonce`, dan PKCE. Salah pintu ditolak dengan arahan |
| `GET /public/registration` | Publik | Buka atau tutup, dan versi teks persetujuan |
| `POST /public/members` | Token pendaftaran dari Google, Turnstile | Nama, WA, kota, kecamatan, usaha, jenis bisnis, alamat opsional, versi teks, dan persetujuan. Skemanya ketat: `email`, `role`, `realm`, `status`, dan ID apa pun ditolak 400. 201; batas percobaan 429 |
| `GET /members` | `members.read` | `page`, `pageSize`, `q`, `province`, `status`. Kolom menurut izin |
| `POST /members/{id}/disable`, `/enable` | `members.manage` | Menonaktifkan mengakhiri semua sesinya |
| `GET`, `PUT /admin/registration` | `registration.manage` | Sakelar, dengan audit |

**Pengecualian isolasi akun, disetujui 27 Desember 2026:** hanya `GET /public/registration` dan `POST /public/members`, karena belum ada sesi aplikasi. Endpoint publik lain butuh persetujuan baru, dan daftarnya tetap tertutup di `access.integration.test.ts`.

### 4A. Perlindungan pendaftaran publik

| Ancaman | Perlindungan |
|---|---|
| Identitas palsu | Email dan ID Google hanya dari token Google yang diperiksa server, dengan email terverifikasi. Tidak ada identitas atau peran dari isian |
| Permintaan diulang | `state` dan `nonce` sekali pakai; token pendaftaran di cookie `__Host-`, disimpan sebagai hash, 10 menit, dan ditandai terpakai di batch yang sama dengan pembuatan akun |
| Dikirim dari situs lain | `Sec-Fetch-Site` atau `Origin`, yang sudah berlaku untuk semua penulisan |
| Robot | Turnstile, diperiksa server; gagal atau tidak terjawab berarti ditolak |
| Percobaan berulang | 5 per akun Google per hari WIB, dihitung sebelum isian diproses |
| Banjir permintaan | Satu aturan rate limiting Cloudflare per IP pada alamat pendaftaran. Paket Free menyediakan **satu** aturan dengan jendela 10 detik. Dipasang pemilik akun; bukan pengganti batas di atas |
| Pendaftaran belum siap | Sakelar tertutup diperiksa server sebelum hal lain. Tanpa versi teks persetujuan, sakelar tidak bisa dibuka |

Pesan untuk email yang sudah dipakai sama bagi semua keadaan dan tidak menyebut pemiliknya.

### 4B. Proyek (Claude)

| Endpoint | Izin | Isi |
|---|---|---|
| `GET /projects` | `projects.read` | `page`, `pageSize`, `q`, `type`, `status`, `clientId`. Cakupan `assigned` hanya proyek yang diikuti |
| `POST /projects` | `projects.manage` | `type`, `clientId`, `name`, `startsOn?`, `targetEndsOn?`, `leadUserId`, `members[]`. Untuk `engagement` (P6-04) ditambah `originProjectId?` dan `adminConfirmation { note, evidenceRef? }`. Syarat jenisnya diperiksa server. 201 `{ id, code }` |
| `GET /projects/form-options?type=`, `/member-options?q=` | `projects.manage` | Klien yang memenuhi syarat jenis itu, dan konsultan yang bersedia beserta keterangan Pusat atau Daerah; tanpa kontak |
| `GET /projects/{id}` | `projects.read` | Ringkasan, anggota, dan tindakan yang boleh. Bukan anggota: 404 |
| `PATCH /projects/{id}` | `projects.manage` | Nama dan tanggal |
| `POST /projects/{id}/status` | `projects.manage` | `status`, `reason?` |
| `POST /projects/{id}/members`, `/members/{memberId}/remove`, `/lead` | `projects.manage` | Tambah, keluarkan, ganti ketua |
| `PUT /projects/{id}/members/{memberId}/delegation` | `clients.delegate` | `groups[]` dan `reason`; `groups` kosong berarti dicabut. Setiap perubahan dicatat |
| `GET /projects/{id}/client` | Anggota dengan delegasi aktif | Hanya kelompok yang dicentang. Tanpa delegasi: 404. Dicatat sekali per hari untuk setiap kelompok, tanpa isinya. Bila catatannya gagal ditulis, datanya tidak dikirim |

**Syarat membuat proyek:**

| Jenis | Klien harus | Syarat lain |
|---|---|---|
| `assessment` | Layak, tidak terarsip, dan belum Selesai atau Tidak lanjut | – |
| `engagement` | Tidak terarsip, dan sekarang di tahap 7, 8, atau 9. Aturan tahap yang ada menjamin Akad sudah dilewati | Super Admin atau Operasional mengonfirmasi administrasinya lengkap. Nama, waktu, catatan, dan rujukan bukti disimpan dan diaudit. Isi syaratnya Q-55 |

Modul `clients` menjawab memenuhi syarat atau tidak lewat `public.ts`; `projects` tidak membaca tabelnya. Kick-off adalah perpindahan pertama ke Berjalan.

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
| `projects.manage` | all | – | all | – | – | – | – |
| `clients.delegate` | all | – | all | – | – | – | – |

| Di dalam proyek | Ketua | Konsultan | QA proyek |
|---|---|---|---|
| Membuka proyek dan daftar anggota | ya | ya | ya |
| Mengubah data, anggota, dan status | – | – | – |
| Memberi delegasi | – | – | – |
| Membuka data klien | menurut delegasi | menurut delegasi | menurut izin sistemnya |

Selama P6-05 ditahan, hanya pemegang `projects.manage` yang mengelola. **Diusulkan, menunggu owner (Q-54):** PIC Pusat mengubah data, anggota, dan status proyeknya sendiri; Supervising Lead hanya melihat proyek, tim, dan statusnya, tanpa data klien kecuali didelegasikan.

**Delegasi tidak pernah otomatis.** Menjadi anggota, termasuk ketua, hanya membuka proyek dan daftar anggotanya. Nama usaha dan bidang kliennya diusulkan ikut tampil bagi anggota aktif, menunggu owner (Q-57). Semua kelompok data bawaannya tertutup, dicentang satu per satu untuk setiap orang, dan butuh alasan. Hak QA atas data klien berasal dari peran sistemnya, bukan dari proyek.

**Jaminan yang selalu diuji:** konsultan tetap 403 di `/clients` dan `/crm`; member 403 di semua route internal, termasuk `/projects`; keuangan klien tidak pernah bisa didelegasikan di sprint ini; dan akses berhenti pada permintaan berikutnya sesudah dicabut, dikeluarkan, atau proyek ditutup.

## 6. Acceptance criteria dan UAT

| # | Kriteria | UAT |
|---|---|---|
| M1 | Akun yang salah pintu ditolak dengan arahan; mengganti pintu di tengah login ditolak | V1 |
| M2 | Pendaftaran tertutup bawaannya. Kirim dua kali menghasilkan satu akun; tanpa persetujuan tidak ada yang tersimpan | V2 |
| M3 | Marketing tidak menerima email, kecamatan, dan alamat, juga lewat pencarian dan jumlah | V3 |
| M4 | Menonaktifkan member langsung mengakhiri semua sesinya | V4 |
| M5 | Sesi member mati sesudah 24 jam tidak aktif dan paling lama 7 hari; sesi internal tidak berubah | Test |
| M6 | Token pendaftaran yang diulang, berakhir, atau milik akun Google lain ditolak; `role`, `realm`, dan `email` di isian ditolak | Test, V2 |
| M7 | Percobaan keenam di hari yang sama ditolak 429, juga bila bersamaan; hari berikutnya (WIB) boleh lagi | Test |
| M8 | Hanya Super Admin yang membuka pendaftaran, dan tidak bisa tanpa versi teks persetujuan; perubahannya diaudit | V2 |
| P1 | 50 proyek yang dibuat bersamaan punya kode berurutan tanpa celah; kirim ulang tidak membuat proyek kedua | Test |
| P2 | Selalu tepat satu ketua aktif; konsultan tidak bersedia tidak bisa dipilih, dan yang sudah bekerja tetap tampil (BR-06) | V5 |
| P3 | Konsultan hanya melihat proyeknya dan kelompok data yang dicentang; lainnya 404 atau tidak ada di jawaban | V6 |
| P4 | Mencabut delegasi, mengeluarkan anggota, menutup proyek, atau klien menjadi Tidak lanjut atau terarsip langsung menghentikan akses. Proyeknya tetap terbuka sampai ditutup manual | V7 |
| P5 | Membuat atau menutup proyek tidak mengubah tahap CRM | V8 |
| P6 | `assessment` ditolak untuk klien yang belum Layak. `engagement` selalu ditolak sampai P6-04; sesudahnya ditolak tanpa Akad atau tanpa konfirmasi administrasi, juga lewat API langsung | V10 |
| P7 | Proyek pendampingan yang menyalin tim dari assessment tidak membawa satu pun delegasi (P6-04) | V11 |
| P8 | Pembukaan data dicatat sekali per hari per orang, proyek, klien, dan kelompok, juga saat bersamaan; setiap perubahan delegasi dicatat; catatan tidak memuat isi data | V12 |
| U1 | Kedua fitur rapi di 375 dan 1280 px, dan isolasi akun berlaku | V9 |

Daftar Batch UAT dibuat saat sprint disetujui. Regresi penuh, satu pemasangan development, dan UAT dijalankan sekali di akhir.

## 7. Keputusan

**Disetujui 27 Desember 2026:** Phase 4 dan sebagian Phase 6 paralel; pembagian Codex dan Claude; satu modul dengan dua jenis proyek, tanpa mewariskan delegasi; Q-08, Q-11, Q-20, Q-29, Q-47 sampai Q-53; cara konfirmasi administrasi (Q-55); dan pengecualian dua endpoint publik di bagian 4.

| Menunggu owner | Menahan |
|---|---|
| Q-54: Project Manager dan wewenang Supervising Lead | P6-05 |
| Q-55: isi syarat administrasi | P6-04 |
| Q-57: nama usaha dan bidang bagi anggota tanpa delegasi | Satu bagian tampilan P6-03 |
| Q-58: ketua merangkap pelaksana | Penugasan, Phase 7 |
| Q-36: teks persetujuan, dan dua kunci Turnstile | **Membuka** pendaftaran |
| Gambar bagan dicocokkan dengan bagian 1A analisis celah | Koreksi alur bila berbeda |
| **Aba-aba mulai implementasi** | Semua kode |

## 8. Perubahan roadmap yang diusulkan

| Bagian | Perubahan |
|---|---|
| Phase 6 | Proyek minimal dikerjakan di sprint ini, dengan dua jenis dan tautan asal. Papan tugas dan lainnya tetap sesudah MVP |
| Sebelum Phase 7 | **Tugas baru: jadwal dan rapat manual** (K1), untuk pra-assessment meeting dan online review meeting |
| Phase 7 | Satu penugasan menerima beberapa jenis kiriman: worksheet internal, laporan akhir, dan slide. Worksheet tidak pernah bisa dibagikan. Ditambah keputusan visit (K5) |
| Sesudah Phase 7 | **Tugas baru: proposal dan scope** sebagai tautan (K6), sebelum modul keuangan |
| Phase 9 | Pengiriman dokumen: laporan dan slide yang lolos QA, dibagikan lewat portal |
| Phase 10 | Tidak berubah |
