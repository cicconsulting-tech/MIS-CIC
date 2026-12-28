# Sprint Member dan Proyek

**Status: usulan yang diperbarui 27 Desember 2026.** Arah arsitektur, pembagian kerja, dan sebagian besar keputusannya disetujui. **Implementasi disetujui terbatas, 27 Desember 2026:** P4-11, lalu P4-12 dengan pendaftaran tetap tertutup. P4-13 dan P6-01 menunggu GO Codex atas kontraknya. Rinciannya di bagian 1A. Bentuknya mengikuti [GIT_WORKFLOW bagian 9](../05-development/GIT_WORKFLOW.md#sebelum-sprint-dimulai), dan alasannya di [CLIENT_JOURNEY_GAP](../00-discovery/CLIENT_JOURNEY_GAP.md).

**Tujuan:** calon klien bisa mendaftar sendiri, dan Tim Pusat bisa membentuk tim proyek dengan akses data klien yang dibatasi.

**Pengecualian yang disetujui pemilik proyek, 27 Desember 2026:** sprint ini mengerjakan Phase 4 dan sebagian Phase 6 bersamaan, sebelum Phase 5. [CLAUDE.md](../../CLAUDE.md) menetapkan satu fase pada satu waktu. Proyek minimal tidak memakai file, email, atau notifikasi, jadi Phase 5 tidak menahannya.

## 1. Pembagian kerja

| Tugas | Penulis | Peninjau | Branch | Risiko |
|---|---|---|---|---|
| P4-11 Pintu masuk member | Codex | Claude | `feature/member-login` | Tinggi |
| P4-12 Pendaftaran member | Codex | Claude | `feature/member-registration` | Tinggi |
| P4-13 Database Member | **Claude** (dialihkan pemilik proyek, 28 Desember 2026) | Codex | `feature/member-database` | Tinggi |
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
| P4-11 Pintu masuk member | **Ya, sudah disetujui** | `0011` baru difinalkan sesudah tinjauan ulang bagian 3 |
| P4-12 Pendaftaran member | **Ya, sesudah P4-11.** Direvisi menjadi *progressive profiling* (bagian 4A.2) di PR #167, belum digabung | **Membuka** pendaftaran: teks persetujuan (Q-36), konfirmasi kebijakan email (Q-59), dan kunci Turnstile |
| P4-13 Database Member | **Ya, disetujui 28 Desember 2026** | Sakelar buka/tutup pendaftaran **ditunda** sampai teks persetujuan sah dan pendaftaran siap dibuka |
| P6-01 Proyek pra-assessment | **Sesudah GO Codex** atas bagian 4B | Peran ketua, konsultan, dan QA. Proyek dikelola pemegang `projects.manage` saja; PIC belum ada |
| P6-02 Delegasi | **Ya, disetujui 27 Desember 2026** | Kodenya digabung sesudah kontrak di bagian 4B.1 mendapat GO Codex |
| P6-03 Proyek Saya | Provisional, bertumpuk di atas P6-02 | Q-57: tanpa delegasi, yang tampil hanya kode, jenis, status, tim, dan tanggal |
| P6-04 Proyek pendampingan | **Tidak** | Q-55: isi syarat administrasi. Server menolak jenis `engagement` sampai tugas ini digabung |
| P6-05 PIC dan Supervising Lead | **Tidak** | Q-54 |

Tidak satu pun yang ditahan mengharuskan pekerjaan sebelumnya dibongkar: peran baru adalah baris baru di `project_roles`, dan kolom untuk pendampingan sudah ada di `0012`. Apakah ketua boleh merangkap pelaksana (Q-58) baru berpengaruh saat penugasan dibuat di Phase 7.

## 2. Pembagian file

| Area | Pemilik |
|---|---|
| `modules/identity`, `platform/http/authenticate.ts`, `session/`, `features/login`, `features/portal`, `features/member-*`, `features/members` | Codex |
| P4-13: berkas member baru di `modules/identity` (pemilik tabel `members`) dan `features/members` | Claude |
| `modules/projects`, `modules/client-access`, `features/projects` | Claude |
| Berkas `modules/clients` yang sudah ada | Claude |
| `database/migrations/0011_members.sql`, utuh, masuk bersama **P4-11** | Codex |
| `database/migrations/0012_projects.sql`, masuk bersama P6-01 | Claude |

**File bersama,** masing-masing diubah satu pihak pada satu waktu:

| File | Aturan |
|---|---|
| Seluruh `packages/contracts/`, dan daftar jenis audit | **Pemiliknya Claude**, juga sesudah PR pembuka. Codex meminta perubahan lewat Claude; kecuali dua hal di bagian 4, perubahannya satu PR kecil yang ditinjau Codex sebelum digabung |
| `app.ts`, `composition-root.ts`, `routes.tsx`, `navigation.ts`, `access.integration.test.ts` | Diubah di commit terakhir setiap PR. Yang digabung kedua mengambil `development` terbaru dulu |
| `AppLayout.tsx`, `DashboardLayout`, `package.json`, `pnpm-lock.yaml` | Tidak diubah |
| Dokumen sprint, PROGRESS, roadmap | Claude |

**Urutan penggabungan, wajib:**

1. PR kontrak bersama (Claude).
2. **P4-11 dengan `0011` utuh** (Codex).
3. **P6-01 dengan `0012`** (Claude). Boleh dikerjakan dan ditinjau bersamaan dengan P4-11, tetapi tidak digabung sebelum langkah 2.
4. P4-12 dan P6-02, mana yang lebih dulu GO.
5. P4-13 dan P6-03, mana yang lebih dulu GO.

P6-04 dan P6-05 menyusul sesudah keputusannya ada, dan tidak menahan akhir sprint.

**Penyimpangan, 27 Desember 2026:** PR #155 (`0012`) digabung pukul 13.34 WIB, satu menit **sebelum** PR #156 (`0011`), dan keduanya sebelum verdict tinjauan silang. Tidak ada dampak pada data: belum ada lingkungan yang dipasangi keduanya, dan pemasangan mengikuti nomor berkas. Diperiksa pada `47011f6` dengan data sintetis: pemasangan baru `0001` sampai `0012` dan upgrade `0010` → `0011` → `0012` menghasilkan skema yang sama, tanpa perubahan data, peran, atau izin lama, dan tanpa pelanggaran foreign key. Kedua migration tidak diubah.

**Pengecualian review, 28 Desember 2026:** pemilik proyek menyetujui PR #164 digabung pada `657849d` tanpa verdict independen Codex pada SHA itu. Dasarnya delta GO Codex di `be6fa9b`, [verifikasi kesetaraan](https://github.com/coreisecconsulting/MIS-CIC/pull/164#issuecomment-8139257369) oleh penulisnya, dan check wajib yang lulus. Hanya untuk PR dan SHA itu; aturan tinjauan silang di [GIT_WORKFLOW](../05-development/GIT_WORKFLOW.md) tidak berubah.

**Penyimpangan, 28 Desember 2026:** PR #168 (`b8bdeb7`) dan PR #169 (`df9f3df`) digabung sebelum ada verdict independen yang tercatat. CI keduanya hijau. Menurut [GIT_WORKFLOW bagian 7](../05-development/GIT_WORKFLOW.md), tinjauannya tetap dilakukan pada `f355aaf` dan `ba04c83`, dan status Verified, pemasangan, serta rilis tertahan sampai GO. #169 berisiko tinggi, karena memuat data pribadi, hak akses, dan sesi. **Selesai:** Codex memberi GO untuk keduanya pada `df9f3df`, 28 Desember 2026.

**Nomor migration:** `0011` Codex, `0012` Claude, `0013` untuk P6-02 (Claude), `0014_minimal_member_profile.sql` untuk revisi P4-12 (Codex, PR #167), dan `0015` dicadangkan untuk pengajuan konsultasi (P4-14). `0013` dan `0014` tidak saling bergantung, jadi tidak saling menunggu. Cadangan yang tidak dipakai dilepas integrator. Koreksi sesudah digabung memakai nomor berikutnya yang dibagikan integrator. Migration yang sudah digabung tidak pernah diubah, jadi `0011` memuat semua yang dibutuhkan P4-11 sampai P4-13.

## 3. Skema database

**`0011_members.sql`**, dimiliki Codex, menurut [DRAFT_SQL_SCHEMA bagian 4](../02-database/DRAFT_SQL_SCHEMA.md) dengan tambahan:

| Tabel | Isi |
|---|---|
| `roles` | Ditambah `realm`, bawaan `internal`. Peran `role-member` ber-realm `member`, beserta izin portal di bagian 5 |
| `members` | Satu akun satu profil. Tanpa `logo_file_id` sampai Phase 5. Nama, email, WA, dan status tetap di `users`. ID tetap UUIDv7. Ditambah **`list_key`**: 32 heksadesimal acak, unik, dengan bawaan `lower(hex(randomblob(16)))` |
| `consent_records` | Tujuan, versi teks, waktu setuju, dan waktu ditarik. Tanpa `client_id` (Q-07) |
| `member_registration` | Satu baris: buka atau tutup (bawaan **tertutup**), versi teks persetujuan, `version`, dan pengubah terakhir |
| `member_onboarding` | Bukti sekali pakai: hash token, ID Google **asli**, email, waktu terbit, berakhir, dan dipakai. Satu bukti aktif per akun Google |
| `member_registration_attempts` | Hash ID Google, hari WIB, dan jumlah; unik per keduanya. **Terpisah dari bukti**, jadi bukti baru tidak mengulang hitungan |

Trigger di `0011`:

- `user_roles`, tambah dan ubah: ditolak bila realm peran berbeda dari realm akunnya.
- `users.realm` dan `roles.realm` tidak bisa diubah.
- `members.list_key` tidak bisa diubah.

**Kelengkapan `0011`,** diperiksa supaya tidak perlu diubah sesudah digabung:

| Kebutuhan | Dipenuhi oleh |
|---|---|
| P4-13: urutan tanpa waktu daftar | `members.list_key`. Harus ada sejak `0011`, karena menambahkannya nanti berarti mengisi ulang baris yang ada |
| P4-13: urutan nama dan tanggal, saringan provinsi | `ix_users_realm_name` yang sudah ada, `ix_members_created`, dan `ix_members_city` |
| P4-13: status dan versi | `users.status` dan `users.version`. Tanpa kolom baru |
| P4-12: isi teks persetujuan | Disimpan di kode menurut versinya, ditinjau lewat PR, dan teks lama tidak diubah. Database hanya menyimpan versinya. Daftarnya **kosong** sampai Q-36 dijawab, jadi pendaftaran memang tidak bisa dibuka |
| P4-12: nama pendaftar | Dari Google bila sah menurut aturan nama di server; bila tidak, satu isian nama. Disimpan sementara di bukti (`google_name`, `0014`) dan dikosongkan saat dipakai |
| P4-14 | Migration tersendiri, tidak mengubah `0011` |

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

Urutan pemeriksaan untuk route setelah login: 401, 403 realm, 403 izin, 409 pembuka layar, lalu 400. Penulisan memakai `version`; pembuatan proyek memakai `requestId`.

Bentuk isian dan jawabannya ada di `packages/contracts`: `realm.ts`, `auth.ts`, `me.ts`, `members.ts` (P4-12), `projects.ts` (P6-01), dan kunci izin di `permissions.ts`. Skema P4-13, dan P6-02 menyusul lewat PR kontrak kecil saat tugasnya dibuka; P6-03 berada di commit pertama PR-nya.

**Dua perubahan yang sudah disepakati di PR fitur,** tanpa PR kontrak terpisah:

- P4-11 menghapus `.optional()` dari `realm` di `/me` pada PR yang sama saat server mulai mengirimnya.
- Jenis audit ditambahkan oleh PR fiturnya beserta namanya di layar, karena setiap jenis langsung tampil sebagai saringan di Riwayat Aktivitas. Kuncinya: `member.registered`, `project.created`, `project.updated`, `project.status-changed`, `project.member-added`, `project.member-removed`, dan `project.lead-changed`.

### 4A. Realm dan sesi (Codex, P4-11)

Realm selalu dibaca dari akun pemilik sesi di database. Tidak pernah dari peran, pintu, cookie lain, atau isian.

| Kelompok route | Internal | Member |
|---|---|---|
| `/api/v1/*` selain yang disebut di bawah | menurut izin | **403** |
| `/api/v1/portal/*` | **403** | menurut izin |
| `GET /api/v1/me`; `GET`, `DELETE /api/v1/me/sessions`; `DELETE /api/v1/me/sessions/{id}` | ya | ya, miliknya sendiri |
| `GET /api/v1/regions/provinces`, `/regions/cities` | ya | ya |

Bawaannya internal: route baru yang tidak disebut otomatis menolak member. `/me/consultant-profile` termasuk internal.

| Kontrak | Kedua realm |
|---|---|
| `GET /me` | Ditambah `realm`. Isian lain tetap: `id`, `name`, `roles`, `permissions`, `scopes`, `ownPermissions` |
| Perangkat | Bentuk dan aturannya sama. Batas tidak aktif menurut realm pemiliknya |
| `POST /auth/logout` | Sama; layar kembali ke pintu realm itu |
| Masa sesi | Internal 12 jam tidak aktif; member 24 jam. Keduanya paling lama 7 hari. Dipakai sama oleh pemeriksaan sesi, daftar perangkat, dan pencabutan |
| Pencabutan | Akun dinonaktifkan: semua sesinya dicabut dalam batch yang sama, dan permintaan berikutnya 401 |
| Cookie | Satu cookie sesi per browser. Masuk lewat pintu lain menggantinya, dan tab lama ditangani isolasi akun yang ada |

**Peran tidak pernah lintas realm.** `GET /admin/roles` hanya mengirim peran internal; membuat atau mengubah pengguna internal dengan peran member dijawab 400 seperti peran yang tidak dikenal; dan database menolaknya lewat trigger. Akun member tidak muncul di `/admin/users`, dan perannya hanya diberikan oleh pendaftaran.

### 4A.1 OAuth, di luar `/api/v1`

| Endpoint | Perilaku |
|---|---|
| `GET /auth/google/start?door=member` | Tanpa `door` berarti internal; nilai lain 400. Pintu disimpan bersama `state`, `nonce`, dan PKCE di cookie tantangan yang ada |
| `GET /auth/google/callback` | Pintu dibaca dari tantangan, tidak pernah dari alamat |
| `GET /auth/options`, `POST /auth/logout` | Tidak berubah |

Sesudah Google membuktikan identitasnya, pintu member memutuskan:

| Keadaan | Hasil |
|---|---|
| Akun member yang sah | Sesi baru, dengan aturan penautan yang sudah ada |
| ID Google cocok dengan satu akun, emailnya dengan akun lain | Ditolak di kedua pintu dengan jawaban yang sama seperti akun tak dikenal, tanpa sesi atau bukti pendaftaran. Alasannya hanya di audit (AUTH-02) |
| Akun internal | Ditolak dengan arahan ke pintu internal, hanya bila ID Google-nya cocok atau Google menjamin emailnya. Selain itu dianggap belum terdaftar. Pintu internal berlaku sebaliknya |
| Belum terdaftar, pendaftaran tertutup | Diberi tahu pendaftaran tertutup. Tidak ada yang ditulis |
| Belum terdaftar, email tidak dijamin Google | Ditolak dengan penjelasan. Tidak ada yang ditulis |
| Belum terdaftar, email dijamin Google | Bukti pendaftaran diterbitkan, lalu ke `/portal/masuk?lanjut=daftar`, halaman yang sama dengan pintu masuk member |

**Email yang diterima (kebijakan MVP):** `@gmail.com` atau akun Google Workspace, memakai `isGoogleAuthoritative` yang sudah dipakai login. Butuh konfirmasi owner sebelum pendaftaran dibuka (Q-59).

### 4A.2 Pendaftaran (Codex, P4-12)

**Progressive profiling, disetujui pemilik proyek 28 Desember 2026.** Mendaftar hanya butuh akun Google dan persetujuan; data lain dilengkapi bertahap. Menggantikan formulir panjang versi pertama (PR #161).

| Tahap | Yang diminta | Akibat |
|---|---|---|
| Mendaftar, di halaman masuk member | Persetujuan yang tidak dicentang dari awal, Turnstile, dan nama hanya bila nama Google tidak sah | Akun, peran, profil minimal beserta `list_key`, persetujuan, audit, dan sesi dibuat bersama. Langsung masuk portal |
| Sesudah masuk, di Profil Member | Nama, WA, provinsi, dan kota. Kecamatan opsional; email terkunci | Profil dasar **lengkap** bila keempatnya sah, dihitung server |
| Mengajukan layanan (P4-14) | Data usaha | Server **wajib** memanggil `requireCompleteMemberProfile` sebelum menyimpan. **Belum ditegakkan** sampai endpoint itu ada |

Portal, informasi layanan, profil, perangkat, dan keluar tetap terbuka walau profil belum lengkap.

**Tepat dua pasangan metode dan alamat** yang boleh dipanggil tanpa sesi dan tanpa `X-Expected-Actor`:

| Metode dan alamat | Butuh | Jawaban |
|---|---|---|
| `GET /api/v1/public/registration` | Tidak ada | `{ isOpen }`. Bila terbuka **dan** cookie buktinya sah: ditambah versi dan isi teks persetujuan, email yang terkunci, dan nama Google bila sah |
| `POST /api/v1/public/members` | Cookie bukti dan Turnstile | 201 `{ id }` beserta cookie sesi member |

Metode lain di alamat itu, dan alamat `/public/*` lain, tidak ada. **Data wilayah:** `/regions/*` tetap butuh login, dan dipakai member di layar profilnya.

**Isian:** versi teks, persetujuan, token Turnstile, dan nama hanya bila Google tidak memberi nama yang sah; selain itu nama ditolak 400. Skemanya ketat; `email`, `role`, `realm`, `status`, data usaha, dan ID apa pun ditolak 400.

**Bukti pendaftaran:**

- Token acak di cookie `__Host-` (HttpOnly, Secure, SameSite=Lax); database hanya menyimpan hash tokennya.
- ID Google disimpan **asli** di bukti, karena login mencari `users.google_sub` dengan nilai asli. Hash ID Google hanya dipakai penghitung.
- Berlaku 10 menit dan sekali pakai. Menerbitkan yang baru menghapus yang lama milik akun Google yang sama. ID Google, email, dan nama dikosongkan saat dipakai; bukti yang berakhir dihapus pada penerbitan berikutnya.

**Urutan `POST`:**

1. Pendaftaran terbuka, dan bukti sah. Bila tidak: 403 dan 401.
2. Percobaan ditambah satu, dalam penulisan **tersendiri** yang tidak ikut batal. Yang keenam pada hari WIB itu ditolak 429.
3. Bentuk isian diperiksa (400), lalu Turnstile: ditolak 403; tidak terjawab atau galat 502. Buktinya masih bisa dipakai selama berlaku.
4. **Satu batch atomik:** memakai bukti, memastikan pendaftaran masih terbuka dengan versi teks yang sama, lalu membuat `users`, `user_roles`, `members`, `consent_records`, sesi, dan audit. Dua langkah pertamanya memakai penjaga baris (`addVersioned`), karena `UPDATE` tanpa baris cocok bukan galat.

| Kegagalan di langkah 4 | Jawaban |
|---|---|
| Bukti sudah dipakai, termasuk dua kiriman bersamaan | 409 `CONFLICT`, dengan arahan masuk lewat pintu member. Tepat satu akun yang ada |
| Email atau ID Google sudah dipakai, di realm mana pun | 409 dengan pesan yang sama. Tidak menyebut pemilik atau realm-nya |
| Pendaftaran baru saja ditutup | 403; tidak ada yang tersimpan, dan buktinya tidak terpakai |
| Versi teks persetujuan berganti | 409; formulir menampilkan teks yang baru dan meminta persetujuan ulang |

| Ancaman lain | Perlindungan |
|---|---|
| Dikirim dari situs lain | `Sec-Fetch-Site` atau `Origin`, yang sudah berlaku untuk semua penulisan |
| Banjir permintaan | Satu aturan rate limiting Cloudflare per IP. Paket Free menyediakan **satu** aturan dengan jendela 10 detik; dipasang pemilik akun, dan bukan pengganti batas di atas |

### 4A.3 Member di dalam aplikasi (Claude, P4-13)

| Endpoint | Izin | Isi |
|---|---|---|
| `POST /api/v1/members/search` | `members.read` | Membaca lewat POST seperti pencarian klien, supaya nama dan WA tidak ada di alamat. Aturannya di bawah |
| `GET /api/v1/members/filter-options` | `members.read` | Pilihan jenis bisnis untuk saringan: data acuan, tanpa jumlah atau data member. Ditambahkan saat rekonsiliasi, karena daftar yang ada membutuhkan izin lain |
| `POST /api/v1/members/{id}/disable`, `/enable` | `members.manage` | `version` dari akunnya. Menjawab `{ id, version }`. Status, pencabutan semua sesi, dan audit `member.disabled` atau `member.enabled` satu batch. Kedua arah mencabut sesi, jadi mengaktifkan tidak menghidupkan sesi lama. Versi usang 409; status yang sudah sama 422 |
| `GET`, `PUT /api/v1/admin/registration` | `registration.manage` | **Ditunda, bukan bagian P4-13** (pemilik proyek, 28 Desember 2026): menunggu teks persetujuan sah dan kesiapan pendaftaran. `isOpen`, versi teks, dan `version`. Tidak bisa dibuka tanpa versi teks. Diaudit |
| `GET`, `PATCH /api/v1/portal/profile` | `portal.profile`, cakupan `own` | Profil sendiri, tanpa ID di alamat (P4-12). `PATCH` menerima nama, WA, provinsi, kota, kecamatan, dan `version`; isian lain, termasuk email, 400. Kota harus berada di provinsinya. Versi usang 409. Audit `member.profile-updated` di batch yang sama, berisi nama kolom saja |

**Status di sprint ini hanya Aktif dan Nonaktif**, dari `users.status`. "Belum mengajukan", "Mengajukan", dan "Klien" menunggu P4-14.

| `/members/search` | Super Admin, Operasional, Manajemen | Marketing |
|---|---|---|
| Pengenal | `id` dan `version`, untuk menonaktifkan | **Tidak ada.** Layar memakai nomor baris |
| Kolom | Nama, WA, usaha, jenis bisnis, kota, provinsi, status, **email, kecamatan, alamat, tanggal daftar** | Nama, WA, usaha, jenis bisnis, kota, provinsi, status |
| `q` mencari | Nama, WA, usaha, kota, email, kecamatan | Nama, WA, usaha, kota |
| Saringan | `province`, `sector`, `status` | Sama |
| Urutan | `name:asc` (bawaan), `createdAt:desc` | `name:asc` saja; `createdAt:desc` 403 |
| Urutan kedua | Selalu `list_key` | Selalu `list_key` |
| Halaman | `page` dan `pageSize` 10, 25, atau 50. **Tanpa cursor** | Sama |
| `total` | Dari syarat yang sama dengan datanya | Sama, jadi tidak pernah dipengaruhi kolom tertutup |

Kolom yang tidak diizinkan tidak di-`SELECT` dan tidak ada di jawaban.

**Waktu daftar tidak boleh tersirat bagi Marketing:**

- ID member dan akun adalah UUIDv7, yang memuat waktu dibuat. Keduanya tidak dikirim dan tidak dipakai mengurutkan, begitu juga `rowid`.
- `list_key` acak dan tetap, jadi halaman berikutnya konsisten. Ia hanya dipakai di dalam query, dan tidak pernah dikirim atau diterima.
- Skemanya ketat: saringan tanggal, `id`, `listKey`, dan urutan lain ditolak 400 untuk semua peran.
- P4-14 tidak boleh mengirim `clients.member_id` ke Marketing.

**Profil yang belum lengkap** (pemilik proyek, 28 Desember 2026): tetap tampil bagi Marketing. Kolom yang kosong ditulis “—”, tanpa status kelengkapan, urutan atau waktu daftar, dan tanda Member baru. “Belum diisi” hanya bagi yang memegang `members.contact.read`.

**Bentuk jawabannya dua,** dibedakan `view`: `full` bagi pemegang `members.contact.read`, dan `limited` bagi yang lain. Skemanya ketat, jadi kolom berlebih ditolak layar.

**Sisa yang diterima:**

- Orang yang membuka daftar setiap hari bisa menyadari ada nama baru. Itu melekat pada hak melihat daftar.
- Kolom kosong memberi petunjuk. Sejak progressive profiling, member yang WA, kota, dan usahanya kosong kemungkinan baru mendaftar atau belum melengkapi profil. Marketing bisa menebaknya, juga lewat saringan provinsi dan jenis bisnis yang tidak memuat baris kosong. Tidak ada waktu yang bisa dibaca dari situ.

**Catatan server** hanya memuat metode, pola alamat, status, lama proses, dan kode galat, seperti sekarang. Isi pencarian tidak pernah dicatat, baik berhasil maupun gagal.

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

**Pembagian per tugas.** P6-01: semua endpoint di atas selain dua yang terakhir. P6-02: `delegation`. P6-03: `/client` dan layar Proyek Saya. Seluruh tabelnya sudah ada di `0012`.

**Yang dibaca menurut cakupan** (P6-01):

| `GET /projects` dan `GET /projects/{id}` | Cakupan `all` | Cakupan `assigned` |
|---|---|---|
| Proyek | Semua | Hanya yang diikuti sebagai anggota aktif, termasuk yang sudah ditutup |
| Kolom proyek | Kode, jenis, status, tanggal, ketua, **nama proyek, alasan status, klien (ID, nama usaha), dan tanda klien Tidak lanjut atau terarsip** | Kode, jenis, status, tanggal, ketua |
| Anggota (rincian) | Nama, peran proyek, Pusat atau Daerah, tanggal masuk | Sama. Tanpa WA dan email |
| `q` mencari | Kode, **nama proyek, nama usaha** | Kode saja |
| Saringan | `type`, `status`, **`clientId`** | `type`, `status`; `clientId` 403 |
| `version` dan tindakan | Hanya pemegang `projects.manage` | – |

Jawaban daftar dan rincian membawa `scope`, `all` atau `assigned`, yang ditetapkan server dari izin pemilik sesi. Bentuk keduanya terpisah di `projects.ts`: yang `assigned` menolak semua isian Tim Pusat.

Urutannya tetap: terbaru dibuat, lalu ID. Halaman 10, 25, atau 50. `total` dihitung dari syarat yang sama dengan datanya, jadi tidak membocorkan klien. Proyek di luar cakupan dijawab 404. Keanggotaan diperiksa di query yang sama dengan datanya, jadi permintaan sesudah dikeluarkan dijawab 404 dan layar membuang data lamanya.

Tanpa klien **dan tanpa nama proyek** di kolom kanan adalah sikap sementara Q-57. Nama proyek adalah teks bebas yang bisa menyebut nama usaha, dan server tidak bisa memastikan isinya; karena itu tidak dikirim, bukan sekadar diperingatkan di formulir.

**Aturan penulisan** (P6-01):

| Hal | Aturan |
|---|---|
| Pemilih anggota | `lead` dan `consultant`: akun aktif berperan Konsultan, profil tidak terarsip, dan bersedia. `qa`: akun aktif berperan sistem QA. Satu peran per orang di satu proyek |
| Pemeriksaan ulang | Kelayakan klien dan kesediaan anggota diperiksa lagi **di dalam batch** penulisannya, bukan hanya sebelumnya |
| Versi | Semua perubahan memakai `version` proyek dan menaikkannya, termasuk anggota dan ketua. Dua perubahan bersamaan: satu berhasil, satu 409 |
| Tepat satu ketua | Index unik mencegah dua ketua; server mencegah nol ketua. Proyek dan ketuanya dibuat dalam satu batch, dan ketua ditolak 422 di `/remove`; satu-satunya jalan adalah menggantinya |
| Ganti ketua | Satu batch: ketua lama ditutup, calon diperiksa lagi, ketua baru ditulis. Gagal di langkah mana pun berarti ketua lama tetap. Pengirim menyebut nasib ketua lama: menjadi `consultant` atau keluar. Untuk tetap, akun, peran, dan profil konsultannya harus masih sah, juga saat batch berjalan; kesediaan tidak disyaratkan, dan kewenangan ketua berhenti (disetujui pemilik proyek 27 Desember 2026) |
| Perubahan peran atau keluar | Baris lama ditutup, baris baru dibuat bila perlu, dan delegasi orang itu dicabut di batch yang sama |
| Kirim ulang | `requestId` yang sama dari pembuat yang sama mengembalikan proyek yang sudah ada |
| `engagement` | Selalu 422 sampai P6-04 |
| Proyek tertutup | Semua perubahan 422. Tidak ada pembukaan kembali |
| Audit | Dibuat, diubah, status, anggota, dan ketua. Memuat ID dan nama kolom, tanpa nama klien dan teks alasan |

**Syarat membuat proyek:**

| Jenis | Klien harus | Syarat lain |
|---|---|---|
| `assessment` | Layak, tidak terarsip, dan belum Selesai atau Tidak lanjut | – |
| `engagement` | Tidak terarsip, dan sekarang di tahap 7, 8, atau 9. Aturan tahap yang ada menjamin Akad sudah dilewati | Super Admin atau Operasional mengonfirmasi administrasinya lengkap. Nama, waktu, catatan, dan rujukan bukti disimpan dan diaudit. Isi syaratnya Q-55 |

Modul `clients` menjawab memenuhi syarat atau tidak lewat `public.ts`; `projects` tidak membaca tabelnya. Kick-off adalah perpindahan pertama ke Berjalan.

**Perpindahan status proyek:** Persiapan → Berjalan atau Dibatalkan; Berjalan ↔ Ditunda; Berjalan atau Ditunda → Selesai atau Dibatalkan. Ditunda dan Dibatalkan wajib beralasan. Selesai dan Dibatalkan adalah akhir.

### 4B.1 Delegasi data klien (Claude, P6-02)

`PUT /api/v1/projects/{id}/members/{memberId}/delegation` menerima `{ version, groups[], reason }` dan menjawab `{ version }`. Bentuknya di `delegations.ts`.

| Hal | Aturan |
|---|---|
| Izin | `clients.delegate` **dan** `projects.read`, keduanya cakupan `all`. Menjadi ketua tidak memberi hak ini |
| Penerima | Anggota aktif berperan `lead` atau `consultant`, dengan akun internal aktif, peran Konsultan, dan profil tidak terarsip. Kesediaan tidak disyaratkan (BR-06). `qa` ditolak 422, karena haknya dari peran sistem |
| Lingkup | Satu orang, satu proyek, dan klien proyek itu. Klien dibaca server; keanggotaan proyek lain dijawab 404 |
| Kelompok | `identity`, `business`, `staffing`, `operations`, `performance`. Lainnya 400. Isinya menggantikan seluruh kelompok sebelumnya; kosong berarti mencabut |
| Tidak ada perubahan | Kelompok yang sama persis, atau mencabut yang memang kosong: 400 di `groups`, tanpa menulis apa pun |
| Keadaan | Proyek tertutup 422. Klien Tidak lanjut atau terarsip 422 untuk memberi; **mencabut selalu boleh** selama proyeknya terbuka |
| Penyimpanan | Satu batch: versi proyek naik, delegasi lama dicabut, yang baru dibuat, dan audit. Syarat penerima dan klien diperiksa lagi di dalam batch. Versi usang 409 |
| Membaca | `GET /projects/{id}` cakupan `all` memuat `members[].delegation` hanya bagi pemegang `clients.delegate`: `null` berarti tanpa akses, dan tidak ada untuk `qa`. Daftar proyek dan cakupan `assigned` tidak pernah memuatnya |
| Audit | `project.delegation-changed`: ID penerima serta kelompok sebelum dan sesudahnya. Tanpa teks alasan, nama klien, dan isi data |

**Akses dihitung ulang di setiap permintaan** oleh modul `client-access`, bukan disimpan di sesi: akun internal aktif, peran Konsultan, profil tidak terarsip, anggota aktif, delegasi belum dicabut, proyek terbuka, dan klien tidak berhenti. Satu saja tidak terpenuhi berarti tanpa akses. P6-03 memakai hasil yang sama untuk membuka datanya.

**Akses yang berakhir tidak pernah hidup lagi sendiri.** Penghitungan ulang saja tidak cukup, karena memulihkan klien atau akun akan membuka lagi delegasi lamanya. Karena itu kejadian berikut mencabut delegasinya untuk seterusnya, dan akses baru harus diberikan ulang beserta alasannya:

| Kejadian | Dicabut oleh |
|---|---|
| Proyek ditutup; anggota keluar atau berganti peran | Trigger `0012`, sudah ada |
| Klien Tidak lanjut atau diarsipkan | Trigger baru di `0013` |
| Akun dinonaktifkan; profil konsultan diarsipkan | Trigger baru di `0013` |
| Peran Konsultan dicabut, lalu diberikan lagi | Pernyataan eksplisit di batch penyimpanan pengguna, sesudah semua peran final ditulis. Bukan trigger, karena menyimpan pengguna selalu menghapus lalu menulis ulang perannya |

**Kontrak integrasi dengan identity (disetujui pemilik proyek dan Codex, 28 Desember 2026).** `D1UserRepository` wajib diberi satu pernyataan dari `composition-root.ts`, yang masuk batch `update` sesudah peran final dan sebelum audit. Identity tidak mengenal delegasi; pernyataannya milik modul `projects`, dan mencabut delegasi aktif orang itu bila `role-consultant` tidak ada di peran finalnya. Tidak ada waktu yang dibandingkan. Jalur baru yang menghapus baris `user_roles` wajib memasukkan pernyataan yang sama; `role-removal.test.ts` menolak penghapusan di berkas lain. SQL langsung di luar aplikasi tidak tercegah; batas dan prosedurnya di [SECURITY_ARCHITECTURE bagian 4](../03-security/SECURITY_ARCHITECTURE.md#peran-hanya-diubah-lewat-identity).

**Dua audit yang berbeda:**

| | Perubahan delegasi (P6-02) | Pembukaan data (P6-03) |
|---|---|---|
| Kejadian | `project.delegation-changed`, setiap kali | Sekali per hari per orang, proyek, klien, dan kelompok, lewat `client_access_days` (Q-52) |
| Isi catatan | Pemberi, penerima, kelompok sebelum dan sesudahnya | Pembuka, proyek, klien, dan kelompok |
| Alasan | Hanya di `client_delegations` (`grant_reason`, `revoke_reason`), beserta riwayatnya. Yang berlaku dibaca pemegang `clients.delegate`; tidak pernah masuk `audit_logs` atau catatan server | – |
| Berakhir sendiri | `revoked_at` terisi dan `revoked_by` kosong; kejadian penyebabnya punya auditnya sendiri | – |

Masa simpan alasan mengikuti kebijakan retensi data klien, yang belum ditetapkan; sampai itu barisnya tidak dihapus.

### 4B.2 Membuka data klien (Claude, P6-03)

`GET /api/v1/projects/{id}/client` menjawab `{ groups }`, bentuknya `delegatedClientSchema`. Izin dasarnya `projects.read`; yang menentukan adalah delegasi milik orang itu, apa pun perannya.

- **Isinya hanya kelompok yang dicentang.** Tanpa ID, kode, bidang, dan nama usaha. Kolom lain tidak di-`SELECT`, dan keuangan ditolak skemanya.
- Proyek yang tidak ada, yang tidak diikuti, dan yang tanpa delegasi dijawab 404 yang sama.
- Syarat akses, data, catatan harian, dan audit berada di satu batch. Bila catatannya gagal, datanya tidak dikirim. Delegasi yang diganti di tengah jalan dibaca ulang sekali.
- Audit `client.data-opened`: satu baris per kelompok per hari WIB, berisi pembuka, proyek, dan kelompok.
- **Layar `/app/proyek-saya`** untuk cakupan `assigned`. Data klien dimuat hanya sesudah tombol Lihat data ditekan, supaya catatannya berarti. Ditutup, akun berganti, atau akses ditolak: datanya dibuang dari layar dan cache. Tanpa polling; layar yang terbuka memeriksa ulang saat tabnya dibuka lagi.

- **Tutup otomatis lima menit, syarat rilis (disetujui pemilik proyek 28 Desember 2026).** Dihitung sejak data pertama kali diterima di pembukaan itu. Kegiatan pengguna dan pemeriksaan ulang tidak memperpanjangnya. Sesudahnya layar dan cache dibersihkan, juga saat tab kembali aktif bila timernya tertahan. Membuka lagi selalu memeriksa akses di server. Jadi data yang sudah tampil bertahan paling lama lima menit sesudah akses dicabut selama browser-nya berjalan, dan yang sudah disalin tidak bisa ditarik.

**Belum diputuskan (bagian Q-57):** apakah penerima delegasi boleh melihat **nama usaha dan nama proyek**. Sampai itu keduanya tidak dikirim, jadi konsultan mengenali proyeknya dari kode.

## 5. Matriks izin

Izin yang tidak disebut berarti ditolak. Baris Member mengikuti [PHASE_4_PLAN 2B](PHASE_4_PLAN.md); baris Proyek adalah usulan dari [AUTHORIZATION_MATRIX](../03-security/AUTHORIZATION_MATRIX.md).

| Izin | Super Admin | Manajemen | Operasional | QA | Marketing | Konsultan | Member |
|---|---|---|---|---|---|---|---|
| `members.read` | all | all | all | – | all, kolom terbatas | – | – |
| `members.contact.read` | all | all | all | – | – | – | – |
| `members.manage` | all | – | all | – | – | – | – |
| `registration.manage` (baru) | all | – | – | – | – | – | – |
| `portal.profile` (baca dan ubah profil sendiri) | – | – | – | – | – | – | own |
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

**Jaminan yang selalu diuji:** konsultan tetap 403 di `/clients` dan `/crm`; member 403 di semua route internal, termasuk `/projects`, dan akun internal 403 di `/portal/*`; keuangan klien tidak pernah bisa didelegasikan di sprint ini; dan akses berhenti pada permintaan berikutnya sesudah dicabut, dikeluarkan, atau proyek ditutup.

## 6. Acceptance criteria dan UAT

| # | Kriteria | UAT |
|---|---|---|
| M1 | Realm silang ditolak **dua arah** untuk setiap route terdaftar: member di route internal, dan internal di `/portal/*`. Route baru yang tidak disebut menolak member | Test, V1 |
| M2 | Akun yang salah pintu ditolak dengan arahan; pintu yang diganti di tengah login ditolak | V1 |
| M3 | Peran member ditolak untuk akun internal, dan sebaliknya, lewat API **dan** lewat penulisan langsung ke database | Test |
| M4 | Sesi member mati tepat sesudah 24 jam tidak aktif dan 7 hari; internal tetap 12 jam dan 7 hari. Daftar perangkat dan pencabutan memakai batas yang sama | Test |
| M5 | Akun yang dinonaktifkan selagi login berjalan tidak mendapat sesi; yang sudah masuk ditolak pada permintaan berikutnya | Test, V4 |
| M6 | Pembuka layar yang hilang atau berbeda ditolak di semua route member dan portal, sebelum datanya dibaca. Jawaban terlambat tidak tampil sesudah akun berganti, juga antar-realm | Test, V9 |
| M7 | Dua kiriman bersamaan dengan bukti yang sama menghasilkan tepat satu akun, peran, profil, persetujuan, dan audit. Kegagalan di langkah mana pun membatalkan semua baris batch itu; penghitung percobaan tetap tersimpan (M10, M11) | Test |
| M8 | Bukti yang diulang, berakhir, atau milik akun Google lain ditolak. Akun baru bisa masuk lagi lewat pintu member dengan ID Google yang sama | Test, V2 |
| M9 | Email atau ID Google yang sudah dipakai di realm mana pun ditolak dengan pesan yang sama, juga bila akun internalnya dibuat bersamaan | Test |
| M10 | Percobaan keenam di hari WIB yang sama ditolak, juga bila bersamaan, sesudah bukti diterbitkan ulang, dan sesudah pendaftaran gagal | Test |
| M11 | Turnstile yang ditolak, tidak menjawab, atau galat tidak membuat apa pun, dan percobaannya tetap terhitung | Test |
| M12 | Email yang tidak dijamin Google ditolak sebelum bukti dibuat | Test, V2 |
| M13 | Pendaftaran tertutup bawaannya; hanya Super Admin yang membuka, dan tidak bisa tanpa versi teks persetujuan | V2 |
| M14 | Marketing tidak menerima email, kecamatan, alamat, dan tanggal daftar lewat data, pencarian, saringan, urutan, atau jumlah. Tidak ada `id`, `userId`, `listKey`, `version`, cursor, waktu, atau UUIDv7 di jawabannya | Test, V3 |
| M15 | `0011` lalu `0012` berjalan dari nol dan di atas `0010` berisi data; peran internal yang ada tidak berubah | Test |
| M16 | Beberapa member bernama sama dengan waktu daftar berbeda, termasuk yang ID-nya sengaja berurutan: urutan Marketing persis mengikuti `list_key`, dan melewati batas halaman tanpa baris hilang atau ganda. `list_key` bukan turunan ID atau waktu, dan tidak bisa diubah | Test |
| M17 | Istilah pencarian, nama, WA, dan email sintetis tidak muncul di catatan server untuk `/members/search` yang berhasil dan yang gagal: 400, 401, 403, 409, 413, dan 500. Pesan galatnya juga tidak mengulang isiannya | Test |
| M18 | ID Google akun A dengan email akun B ditolak di kedua pintu, di realm yang sama maupun berbeda, juga bila akun B dibuat atau ditautkan di tengah login. Browser tidak bisa membedakannya dari akun tak dikenal, baik emailnya dijamin Google maupun tidak, dan baik pendaftaran terbuka maupun tertutup. Tidak ada sesi, bukti pendaftaran, atau perubahan akun; auditnya tanpa email, ID Google, dan token | Test |
| P1 | 50 proyek yang dibuat bersamaan punya kode berurutan tanpa celah; kirim ulang tidak membuat proyek kedua | Test |
| P2 | Selalu tepat satu ketua aktif; konsultan tidak bersedia tidak bisa dipilih, dan yang sudah bekerja tetap tampil (BR-06) | V5 |
| P3 | Konsultan hanya melihat proyeknya dan kelompok data yang dicentang; lainnya 404 atau tidak ada di jawaban | V6 |
| P4 | Mencabut delegasi, mengeluarkan anggota, menutup proyek, atau klien menjadi Tidak lanjut atau terarsip langsung menghentikan akses. Proyeknya tetap terbuka sampai ditutup manual | V7 |
| P5 | Membuat atau menutup proyek tidak mengubah tahap CRM | V8 |
| P6 | `assessment` ditolak untuk klien yang belum Layak. `engagement` selalu ditolak sampai P6-04; sesudahnya ditolak tanpa Akad atau tanpa konfirmasi administrasi, juga lewat API langsung | V10 |
| P7 | Proyek pendampingan yang menyalin tim dari assessment tidak membawa satu pun delegasi (P6-04) | V11 |
| P8 | Pembukaan data dicatat sekali per hari per orang, proyek, klien, dan kelompok, juga saat bersamaan; setiap perubahan delegasi dicatat; catatan tidak memuat isi data | V12 |
| P9 | Cakupan `assigned` tidak menerima nama proyek, ID atau nama klien, alasan status, dan tanda klien, juga tidak bisa menebaknya lewat pencarian, saringan, atau jumlah | Test, V6 |
| P10 | Klien yang menjadi tidak layak, atau konsultan yang menjadi tidak bersedia, tepat sebelum penyimpanan tetap ditolak tanpa sisa baris atau nomor kode | Test |
| P11 | Tidak pernah ada proyek tanpa ketua: ketua tidak bisa dikeluarkan, penggantian yang gagal di tengah mempertahankan ketua lama, dan dua penggantian bersamaan menghasilkan satu ketua serta satu 409 | Test |
| P12 | Anggota yang dikeluarkan mendapat 404 di daftar, rincian, dan jumlah pada permintaan berikutnya; jawaban yang terlambat tidak menampilkan kembali proyeknya | Test |
| P13 | Tanpa delegasi, tidak ada akses. Setiap syarat akses yang gugur satu per satu menghentikannya pada permintaan berikutnya | Test |
| P14 | Klien dipulihkan atau dibuka kembali, akun diaktifkan lagi, profil dipulihkan, peran diberikan lagi, atau anggota masuk lagi: delegasi lama tetap mati. Menyimpan pengguna tanpa mengubah perannya tidak mencabut apa pun. Berlaku juga bila peran dicabut dan dikembalikan pada milidetik yang sama, dan penyimpanan pengguna yang batal tidak mencabut apa pun | Test, V7 |
| P15 | Delegasi ditolak untuk QA, anggota proyek lain, akun yang tidak sah, dan kelompok keuangan, lewat API **dan** penulisan langsung ke database. Syarat yang berubah tepat sebelum disimpan tidak menyisakan apa pun | Test |
| P16 | Dua perubahan bersamaan menghasilkan satu 200, satu 409, juga bila isinya sama persis, dan paling banyak satu delegasi aktif | Test |
| P17 | Delegasi hanya tampil di rincian bagi pemegang `clients.delegate`; tidak ada di daftar, jumlah, pencarian, cakupan `assigned`, pesan galat, catatan server, maupun isi audit. Audit hanya memuat ID penerima serta kelompok sebelum dan sesudahnya; teks alasan, isi data, dan nama klien tidak | Test |
| U1 | Kedua fitur rapi di 375 dan 1280 px, dan isolasi akun berlaku | V9 |

Langkah ujinya di [BATCH_UAT_MEMBER_PROJECT](BATCH_UAT_MEMBER_PROJECT.md). Regresi penuh, satu pemasangan development, dan UAT dijalankan sekali di akhir.

## 7. Keputusan

**Disetujui 27 Desember 2026:** Phase 4 dan sebagian Phase 6 paralel; pembagian Codex dan Claude; satu modul dengan dua jenis proyek, tanpa mewariskan delegasi; Q-08, Q-11, Q-20, Q-29, Q-47 sampai Q-53; cara konfirmasi administrasi (Q-55); pengecualian dua endpoint publik di bagian 4A.2; status Aktif dan Nonaktif; email Gmail dan Workspace untuk MVP; serta Claude sebagai pemilik kontrak bersama.

| Menunggu owner | Menahan |
|---|---|
| Q-54: Project Manager dan wewenang Supervising Lead | P6-05 |
| Q-55: isi syarat administrasi | P6-04 |
| Q-57: nama usaha dan bidang bagi anggota tanpa delegasi | Satu bagian tampilan P6-03 |
| Q-58: ketua merangkap pelaksana | Penugasan, Phase 7 |
| Q-36: teks persetujuan; dua kunci Turnstile; dan Q-59: konfirmasi kebijakan email | **Membuka** pendaftaran |
| Gambar bagan dicocokkan dengan bagian 1A analisis celah | Koreksi alur bila berbeda |
| GO Codex atas penyelesaian temuan Medium | P4-13, dan finalisasi `0011` |
| GO Codex atas kontrak Proyek, bagian 4B dan `0012` | P6-01 |

## 8. Perubahan roadmap yang diusulkan

| Bagian | Perubahan |
|---|---|
| Phase 6 | Proyek minimal dikerjakan di sprint ini, dengan dua jenis dan tautan asal. Papan tugas dan lainnya tetap sesudah MVP |
| Sebelum Phase 7 | **Tugas baru: jadwal dan rapat manual** (K1), untuk pra-assessment meeting dan online review meeting |
| Phase 7 | Satu penugasan menerima beberapa jenis kiriman: worksheet internal, laporan akhir, dan slide. Worksheet tidak pernah bisa dibagikan. Ditambah keputusan visit (K5) |
| Sesudah Phase 7 | **Tugas baru: proposal dan scope** sebagai tautan (K6), sebelum modul keuangan |
| Phase 9 | Pengiriman dokumen: laporan dan slide yang lolos QA, dibagikan lewat portal |
| Phase 10 | Tidak berubah |

## 9. Penyelesaian temuan tinjauan

Temuan Codex pada PR #151, SHA `4383af6f608bd927ae367dad757eabe6ed1d499e`. Kolom terakhir **disalin dari tinjauan ulang Codex** pada [PR #153](https://github.com/coreisecconsulting/MIS-CIC/pull/153), yang digabung pada SHA `ef5e4f27b449585588e37be982b3ed95414a0667`; penulis tidak menyatakan temuannya sendiri selesai.

| Temuan | Yang diminta | Diperbaiki di | Acceptance | Verdict Codex |
|---|---|---|---|---|
| **High 1**, realm dan peran | Realm dari akun sesi di server | 4A | M1 | Resolved |
| | Peran lintas realm dilarang di server dan database | 3 (`roles.realm` dan trigger), 4A | M3 | Resolved |
| | Kontrak `/me`, perangkat, logout, masa sesi, dan pencabutan dibekukan | 4A | M4, M5 | Resolved |
| | Penolakan dua arah dan batas sesi | 4A, 5 | M1, M2, M4 | Resolved |
| **High 2**, identitas dan onboarding | Pemindahan ID Google dari bukti ke akun | 3 (`member_onboarding`), 4A.2 | M8 | Resolved |
| | Kebijakan Gmail dan Workspace yang sama dengan login | 4A.1, Q-59 | M12 | Resolved |
| | Bukti sekali pakai dan semua data dibuat atomik | 4A.2, urutan langkah 4 | M7 | Resolved |
| | Hitungan harian bertahan saat bukti baru atau gagal | 3 (`member_registration_attempts`), 4A.2 langkah 2 | M10 | Resolved |
| | Bersamaan, diulang, bentrok lintas realm, dan Turnstile | 4A.2 | M7 sampai M11 | Resolved |
| **High 3**, urutan migration | `0011` utuh bersama P4-11, milik Codex | 2, 3 | M15 | Resolved |
| | `0012` milik Claude, digabung sesudah `0011` | 2, urutan penggabungan | M15 | Resolved |
| | Rujukan P4-14 diselaraskan menjadi `0013` | PHASE_4_PLAN, MIGRATION_STRATEGY, DATA_DICTIONARY | – | Resolved |
| | Migration yang sudah digabung tidak diubah | 2, nomor migration | – | Resolved |
| **Medium**, kontrak dan acceptance | OAuth dipisah dari API | 4A.1 | M2 | Partial secara keseluruhan |
| | Dua pengecualian sebagai metode dan alamat | 4A.2 | M6 | Partial secara keseluruhan |
| | Data wilayah seminimal mungkin | 4A.2 | – | Partial secara keseluruhan |
| | Profil sendiri dan status dibekukan | 4A.3 | – | Partial secara keseluruhan |
| | Kolom, pencarian, saringan, urutan, halaman, dan jumlah untuk Marketing | 4A.3 | M14 | Partial secara keseluruhan |
| | Pembuka layar, jawaban terlambat, dan dinonaktifkan saat login | 4A | M5, M6 | Partial secara keseluruhan |

**Sisa temuan Medium,** dikoreksi sesudah SHA itu. Verdict-nya menunggu tinjauan ulang Codex:

| Yang diminta | Diperbaiki di | Acceptance | Verdict Codex |
|---|---|---|---|
| Urutan kedua yang stabil dan tidak berasal dari waktu daftar | 3 (`list_key`), 4A.3 | M16 | |
| Jawaban dan paginasi tanpa pengenal yang memuat waktu | 4A.3 | M14, M16 | |
| Saringan dan urutan tanggal ditolak | 4A.3 | M14 | |
| Isi pencarian tidak tercatat saat berhasil maupun gagal | 4A.3 | M17 | |
| `0011` lengkap sebelum digabung | 3, kelengkapan `0011` | M15 | |
| M7 menyebut pembatalan baris secara jelas | 6 | M7 | |

**Tinjauan Codex atas kontrak Project Foundation** (NO-GO pada SHA yang sama), dikoreksi sesudahnya:

| Temuan | Diperbaiki di | Acceptance | Verdict Codex |
|---|---|---|---|
| High: daftar terlingkup bisa mengungkap klien lewat `clientId`, pencarian, jumlah, atau nama proyek | 4B, yang dibaca menurut cakupan; `projects.ts` | P9, P12 | |
| Medium: tepat satu ketua, dan kelayakan dijaga saat penulisan | 4B, aturan penulisan | P2, P10, P11 | |
