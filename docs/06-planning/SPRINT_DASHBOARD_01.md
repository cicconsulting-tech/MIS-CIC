# Sprint Dashboard-01: Dashboard Internal dan What's New

**Tujuan:** Beranda yang berguna untuk pekerjaan harian Tim Pusat, dan pemberitahuan fitur baru di header. Dokumen ini acuan sprint; daftar ujinya di [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md). Aturan mainnya di [GIT_WORKFLOW bagian 7 sampai 9](../05-development/GIT_WORKFLOW.md#7-pemeriksaan-menurut-risiko).

**Dimulai:** 27 Desember 2026 dari `development` `097bb7d`, atas permintaan pemilik proyek.

## Tugas

| Tugas | Pemilik | Branch | Risiko | Status |
|---|---|---|---|---|
| DSH-01 Dashboard internal (P4-15) | Claude | `feature/internal-dashboard` | Tinggi: hak akses dan data per kolom | **Integrated**, PR #135, `b807483`; [CI integrasi](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52017204032) lulus |
| DSH-02 Penyelarasan prototype: Agenda Terdekat, Perjalanan Klien, dan Expertise Konsultan | Claude | `feature/dashboard-prototype-alignment` | Tinggi: hak akses pada data gabungan | **Integrated**, PR #139, `ce73256` |
| WNW-01 What's New dan integrasi header | Codex | `feature/whats-new` | Sedang: tampilan dan LocalStorage, tanpa data pribadi | **Integrated**, PR #136, `f4b04d2` |
| UIF-01 Perbaikan favicon yang masih salah | Codex | `fix/favicon-branding` | Rendah | **Integrated**, PR #138, `1fdd353` |
| UIF-02 Keluar di bawah menu samping, dan peran di bawah nama akun | Claude, atas permintaan pemilik proyek; termasuk `AppLayout.tsx` dan `DashboardLayout` | `feature/sidebar-logout-account-role` | Tinggi: menyentuh sesi dan jawaban `/me` | Menunggu tinjauan silang Codex. **Bukan** bagian kandidat rilis keamanan `22f0af5` |

**Commit sprint:** `ce732561bbb12453b971601b31d5ab3c65d69558` di `development`, memuat keempat tugas. [CI integrasinya](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52019213356) lulus. Belum dipasang di lingkungan mana pun.

**Calon commit akhir:** `5d8ff6a2d62ba34ac87afeab9cb98722cfac407a`, memuat semua perbaikan (PR #142, #143, dan #144), dengan [CI integrasi](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52036259362) lulus. Sesudahnya hanya dokumentasi yang berubah. **`main` (`d01083b`) bukan kandidat rilis:** isinya masih sebelum perbaikan H1 dan TD-26.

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
| Follow up saya | Yang PIC-nya pengguna itu: jumlah yang jatuh tempo hari ini dan yang lewat tenggat menurut WIB, dan pintasan ke yang paling lama | Sama |
| Angka konsultan | Bersedia, dari semua profil yang tidak diarsipkan | `consultants.read` cakupan `all` |

- Bagian klien dan bagian konsultan **berdiri sendiri**: cukup punya salah satunya dengan cakupan `all` untuk membuka ringkasan.
- **Konsultan** ditolak server (403), dan Beranda-nya hanya memuat aksi cepat.
- Bagian yang tidak boleh dilihat **tidak dibaca dan tidak ada** di jawaban, bukan nol.
- **Tidak termasuk:** member baru (menunggu P4-13), peta dan tren (Phase 11), serta Beranda Konsultan.
- **Batas yang diketahui:** angka "semua PIC" membuka papan CRM, karena Data Klien belum punya saringan follow up.
- **Pemakaian D1**, diukur di lokal dengan data sintetis dan satu follow up per klien, satu batch untuk klien:

  | Klien | Tanpa follow up (QA) | Dengan follow up |
  |---|---|---|
  | 300 | 315 baris | 992 baris |
  | 3.300 | 3.315 baris | 10.442 baris |

  Selisihnya hampir seluruhnya dari "Belum di-follow up". Target Phase 11 (di bawah 2.000 baris) terpenuhi sampai sekitar 600 klien; sesudah itu perlu ditinjau.

## DSH-02 Penyelarasan prototype

Diminta pemilik proyek 27 Desember 2026. **What's New dan Agenda Terdekat adalah dua fitur terpisah:** What's New berisi pembaruan aplikasi di header, dan Agenda Terdekat berisi kegiatan operasional di Beranda.

| Bagian | Isi | Yang melihat |
|---|---|---|
| Agenda Terdekat | Follow up klien dari semua PIC: lewat tenggat, hari ini, dan setiap hari sampai 10 hari ke depan, menurut WIB. Paling banyak 5, 10, dan 10, beserta jumlah sebenarnya | `clients.read` dan `clients.notes.read` cakupan `all`; QA dan Konsultan tidak |
| Perjalanan Klien | Menggantikan panel "Klien per tahap", dengan Selesai dan Tidak lanjut di daftar yang sama | `clients.read` cakupan `all` |
| Expertise Konsultan | Donat penetapan expertise konsultan yang bersedia dan tidak diarsipkan: tujuh terbanyak dan Lainnya; aturannya di [Tinjauan akhir](#tinjauan-akhir) | `consultants.read` cakupan `all` |

- **Jenis agenda lain belum tampil di mana pun**, karena sumbernya belum ada: konsultasi dan rapat (Phase 8), tenggat pekerjaan (Phase 6), tenggat IBC dan QA (Phase 7), dan kegiatan umum (usulan [Agenda Management](IMPLEMENTATION_ROADMAP.md#usulan-agenda-management)). Setiap sumber nanti membawa izinnya sendiri.
- **Follow up saya tetap ada** di samping agenda. Keputusan pemilik proyek 27 Desember 2026: isinya dua angka dan satu pintasan ke follow up pribadi yang paling lama jatuh tempo, sedangkan agenda adalah daftar operasional tim.
- **Tanpa** migration, izin, atau dependency baru.
- **Pemakaian D1** bagian klien 1.041 baris pada 300 klien. Bagian konsultan sekitar 6.800 baris pada 500 konsultan dengan 1.200 penetapan, sebanding dengan jumlah konsultannya.

## Tinjauan akhir

Dilakukan 27 Desember 2026 pada `ce73256`. **Hasil awal: NO-GO**, 1 tinggi, 2 sedang, dan 5 rendah. Semua perbaikannya, termasuk TD-26, kini GO dan sudah digabung.

| Bagian | Peninjau | Hasil |
|---|---|---|
| What's New, PR #136 | Claude, bukan penulisnya | **GO**, tanpa temuan sedang atau lebih; [rinciannya](https://github.com/coreisecconsulting/MIS-CIC/pull/136) |
| Favicon, PR #138 | Claude, bukan penulisnya | **GO**, tanpa temuan sedang atau lebih; [rinciannya](https://github.com/coreisecconsulting/MIS-CIC/pull/138) |
| Dashboard dan penyelarasan prototype, PR #135 dan #139 | Codex | **NO-GO**: H1, M1, M2, dan L1 di bawah |
| Perbaikan dashboard, PR #143 | Codex, pada `a74088b` | **GO** ruang lingkup kode; H1, M1, M2, dan L1 terverifikasi |
| Perbaikan What's New dan favicon, PR #142 | Claude, pada `0962e44` | **GO**; L2 sampai L4 selesai. L5 tinggal uji di Safari atau iPhone (O2) |
| Isolasi akun untuk pembacaan (TD-26), PR #144 | Codex, pada `bcc0d6a`, sesudah digabung | **GO** ruang lingkup kode, tanpa temuan yang memblokir; [hasilnya](https://github.com/coreisecconsulting/MIS-CIC/pull/144#issuecomment-8108358572) |
| Keamanan PR #129, #131, #132, dan #133 | Codex, pada baseline `03f8919` | **GO ruang lingkup kode**, tanpa temuan yang memblokir; [buktinya](#bukti-tinjauan-keamanan) |

**GO ruang lingkup kode bukan kesiapan rilis.** GO berarti kodenya sudah ditinjau. Yang tetap belum terbukti:

| Bagian | Yang belum diverifikasi di lingkungan | Dibuktikan lewat |
|---|---|---|
| Login, PR #132 | Login Google sungguhan sesudah perubahan, di development dan production | O1; [verifikasi production](#verifikasi-production-f9967f4) |
| Log, PR #133 | `code` dan `state` tidak tampil di catatan Cloudflare | O5 |
| Pagar perintah, PR #129 dan #131 | Izin login Cloudflare di komputer kerja masih perlu dibatasi; pagar bukan batas keamanan | TD-16 dan TD-24 |
| Dashboard, What's New, dan favicon | Belum dipasang di lingkungan mana pun | Batch UAT gabungan |

### Bukti tinjauan keamanan

Ditulis Codex di setiap Pull Request pada 27 Desember 2026. Test lokalnya memakai Google tiruan dan D1 Miniflare; tidak ada perintah ke D1 remote.

| PR | Commit yang ditinjau | Bukti | Belum diverifikasi di lingkungan |
|---|---|---|---|
| [#129](https://github.com/coreisecconsulting/MIS-CIC/pull/129#issuecomment-8107279796) | `c49188b` | 198 test skrip | Izin dan kredensial Cloudflare di komputer kerja |
| [#131](https://github.com/coreisecconsulting/MIS-CIC/pull/131#issuecomment-8107280867) | `b6d6401` | 198 test skrip yang sama | Hook dan kredensial Windows operator |
| [#132](https://github.com/coreisecconsulting/MIS-CIC/pull/132#issuecomment-8107281857) | `0b64b92` | 62 test API gabungan | O1 dengan akun Google sungguhan |
| [#133](https://github.com/coreisecconsulting/MIS-CIC/pull/133#issuecomment-8107282742) | `8b9d0b8` | 62 test API dan 198 test skrip yang sama | O5 di Observability |

### Temuan

| # | Tingkat | Temuan | Perbaikan | Pemilik |
|---|---|---|---|---|
| H1 | **Tinggi** | Ringkasan tidak terikat pada akun yang membuka layar. Bila akun berganti di tab lain dan `/me` belum tahu, agenda dan follow up akun baru tampil di bawah nama akun lama | Permintaan menyebut pembukanya, dan server menolak 409 `ACTOR_MISMATCH` sebelum membaca ringkasan. Memakai `sameActor` dan `usePrivateRead` yang sudah ada | Claude |
| M1 | Sedang | Expertise dipotong di 50 kategori, dan unit hitungnya tidak dijelaskan | Dihitung per penetapan; tujuh kategori dan Lainnya; jumlah orang terpisah; keadaan kosong dibedakan | Claude |
| M2 | Sedang | Follow up saya mengulang daftar di agenda | Dua angka dan satu pintasan | Claude |
| L1 | Rendah | Bagian konsultan ikut tertutup bila pengguna tidak punya akses klien | API dan layar memakai syarat yang sama per bagian | Claude |
| L2 | Rendah | Catatan What's New menyebut "tindak lanjut", sedangkan layarnya "Follow up" | Pakai "Follow up"; ID catatannya tetap | Codex |
| L3 | Rendah | Manajemen diberi tahu bisa mencatat penyelesaian, padahal hanya boleh melihat | Kalimat yang benar untuk semua pembacanya | Codex |
| L4 | Rendah | Relevansi catatan tidak memeriksa cakupan izin | Periksa cakupan `all` | Codex |
| L5 | Rendah | Favicon belum dicoba di Safari atau iOS, dan berkas lamanya masih tersedia | Uji di HP saat UAT; hapus berkas lama | Codex |

**Aturan expertise, keputusan pemilik proyek 27 Desember 2026:** yang dihitung konsultan bersedia dan tidak diarsipkan. Unitnya pasangan konsultan dan expertise, masing-masing sekali. Pembaginya semua penetapan, termasuk yang tidak masuk tujuh besar. Expertise nonaktif yang masih melekat tetap dihitung dan ditandai. Jumlah yang sama diurutkan menurut urutan pilihan, lalu ID.

### TD-26: isolasi akun untuk semua pembacaan

Lanjutan H1, ditetapkan pemilik proyek sebagai perbaikan keamanan wajib sebelum rilis production berikutnya. Codex mereproduksi tujuh layar yang mencampur dua akun.

- **Terikat sekarang: 20 GET.** Yang baru 19: `/crm/board`, `/crm/board/columns/:key`, `/crm/settings`, `/clients/:id` beserta `/stages` dan `/followups`, `/clients/filter-options` dan `/form-options`, `/consultants`, `/consultants/:id`, `/linkable-users`, `/filter-options`, dan `/form-options`, `/me/consultant-profile`, `/me/sessions`, `/admin/users`, `/roles`, `/options`, dan `/audit-logs`. `/dashboard/summary` sudah lebih dulu.
- **Inventarisnya diambil dari route yang terdaftar**, bukan daftar tangan, jadi tidak ada GET lain yang terlewat, dan route baru yang lupa menggagalkan CI.
- **Pengecualian** dan alasannya di [SECURITY_ARCHITECTURE](../03-security/SECURITY_ARCHITECTURE.md#pengecualian-isolasi-akun).
- **Ikut diperbaiki:** pemulihan akun bisa berputar tanpa henti bila satu alamat terus ditolak dan yang lain diterima.
- **Saat dipasang:** minta semua pengguna memuat ulang halaman. Tab lama mendapat pesan itu, tanpa data.
- **Runner UAT** perlu mengirim `X-Expected-Actor` di setiap GET. Codex menyesuaikannya sebelum Batch UAT.

**Catatan rilis.** Kedua fitur yang diumumkan memang ada di production `f9967f4` dan di development. Dashboard baru **belum** diumumkan, dan itu benar: catatannya ditambahkan bersama rilisnya, bukan sebelumnya. Tidak ada pembeda lingkungan di kode, jadi aturan ini dijaga saat menyiapkan rilis.

## Akhir sprint

Berurutan. Satu langkah yang belum terpenuhi menahan langkah sesudahnya.

| # | Langkah | Keadaan, 27 Desember 2026 | Pemegang |
|---|---|---|---|
| 1 | Semua tugas dan perbaikan Integrated dengan CI hijau | ✅ `5d8ff6a`, [CI integrasi](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52036259362) | – |
| 2 | Tinjauan DSH-01, DSH-02, WNW-01, UIF-01, dan perbaikannya (PR #142 dan #143) | ✅ GO; [hasilnya](#tinjauan-akhir) | – |
| 3 | Tinjauan keamanan PR #129, #131, #132, dan #133 | ✅ GO ruang lingkup kode, [tertulis](#bukti-tinjauan-keamanan) | – |
| 4 | Tinjauan TD-26 | ✅ GO ruang lingkup kode, [tertulis](https://github.com/coreisecconsulting/MIS-CIC/pull/144#issuecomment-8108358572) | – |
| 5 | Regresi penuh lokal (`pnpm check`) dan pengujian lintas modul pada commit akhir | ✅ 27 Desember 2026, pada kode yang identik dengan `5d8ff6a`: 1.637 test API, 866 test web, dan 198 test skrip lulus, tanpa yang dilewati; lint, tipe, batas modul, dan build lulus. Lintas modul: angka Beranda dibandingkan dengan CRM oleh test; di layar lewat U1, U7, U11, dan U13 | – |
| 6 | Runner UAT mengirim `X-Expected-Actor` di setiap GET | ⬜ | Codex |
| 7 | [Pemeriksaan sebelum memasang](#sebelum-memasang), lalu persetujuan pemasangan | ⬜ Tinggal titik pemulihan dan persetujuan | Pemilik proyek |
| 8 | Satu pemasangan development, lalu smoke test | ⬜ Yang berjalan masih `097bb7d` | Pemilik proyek |
| 9 | [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md), satu putaran perbaikan, dan uji ulang yang terdampak saja | ⬜ | Bersama |
| 10 | Status Verified, dan TD yang sudah diperbaiki ditutup | ⬜ | Claude; disetujui pemilik proyek |

### Sebelum memasang

Isi [daftar periksa pemasangan](../05-development/GIT_WORKFLOW.md#9-batch-uat-dan-pemasangan-development), dari `097bb7d` ke `5d8ff6a`. Diperiksa lagi bila commit akhirnya berubah.

| Pemeriksaan | Hasil |
|---|---|
| Migration yang belum terpasang | ✅ Tidak ada. Terakhir `0010`, sudah ada di `097bb7d` |
| Worker lama cocok dengan skema | ✅ Skemanya sama |
| Dependency, konfigurasi Worker, dan workflow | ✅ Tidak berubah |
| CI pada commit yang dipasang | ✅ `5d8ff6a` |
| Cara mundur | ✅ Pasang kembali Worker `097bb7d`; skemanya tetap. Tab versi baru perlu dimuat ulang, karena Beranda-nya memakai endpoint yang belum ada di sana. Perlindungan TD-26 dan H1 ikut hilang selama mundur |
| Titik pemulihan D1: waktu, database, dan bookmark | ⬜ Dicatat pemilik proyek tepat sebelum memasang |
| Pemberitahuan ke pengguna | ⬜ Minta memuat ulang halaman sesudah pemasangan |

## Yang masih terbuka

Dipisahkan menurut pengaruhnya. Rincian utang teknis tetap di [TECHNICAL_DEBT](TECHNICAL_DEBT.md), dan syarat rilis di [EOR bagian 3](EARLY_OPERATIONAL_RELEASE.md#3-acceptance-criteria).

### Blocker rilis

Satu saja yang terbuka berarti pemasangan production berikutnya tetap **NO-GO**.

| # | Hal | Selesai bila | Pemegang |
|---|---|---|---|
| R1 | INC-01, aktivitas tulis di production | Pelaku, izin, dan jenis datanya diketahui, dan penahanannya diputuskan | Pemilik proyek |
| R2 | Izin untuk `f9967f4` | Ada izin tertulis. [Pengecualian rilis terbatas](../04-infrastructure/LIMITED_PRODUCTION_EXCEPTION.md) hanya untuk `7d0b29c` | Pemilik proyek |
| R3 | [Verifikasi production](#verifikasi-production-f9967f4) belum lengkap | Semua barisnya terpenuhi | Pemilik proyek |
| R4 | TD-26, isolasi akun untuk pembacaan. Sudah di `development`, belum di `main` | Tinjauannya sudah GO. Tinggal dibawa ke `main` sesudah sprint Verified | Pemilik proyek |
| R5 | Sprint EOR-01 dan Dashboard-01 belum Verified | Batch UAT gabungan lulus | Bersama |
| R6 | TD-16, token Cloudflare | Token development diganti, dan token production punya masa berlaku. Paling lambat 25 Januari 2027 | Pemilik proyek |
| R7 | TD-18, sisa lintas tab dan perangkat | **Diterima bersyarat untuk EOR**, 26 Desember 2026; ditinjau lagi paling lambat 25 Januari 2027. Batal bila kode perpindahan tahap berubah tanpa mengulang UAT-nya. Tidak menahan selama syaratnya terpenuhi | Pemilik proyek |
| R8 | Syarat EOR lain: E6 sampai E9 untuk gerbang A, E10 sampai E14 untuk gerbang B | Sesuai dokumen EOR | Bersama |

### Technical debt

Tidak menahan rilis. **Tidak dikerjakan di sprint ini.**

| Kelompok | ID |
|---|---|
| Sudah diperbaiki; ditutup saat sprint Verified | TD-08, TD-14, TD-15. Skenarionya lulus di `0e289db` |
| Hanya aman selama impor dan ekspor tertutup di production | TD-03, TD-04, TD-06, TD-07, TD-09 |
| Lainnya | TD-12, TD-13, TD-17, TD-19 sampai TD-23, dan TD-25 (baris D1 untuk "Belum di-follow up") |

### Improvement

Bukan kerusakan. Masing-masing butuh persetujuan sebelum dikerjakan.

- Saringan follow up di Data Klien, supaya angka "semua PIC" membuka daftarnya, bukan papan CRM.
- Kartu member baru di Beranda, menunggu P4-13.
- [Agenda Management](IMPLEMENTATION_ROADMAP.md#usulan-agenda-management) untuk kegiatan umum komunitas. Arah izinnya sudah ditetapkan (Q-46); pengerjaannya belum disetujui.
- Beranda Konsultan, peta, dan tren, menurut fasenya di roadmap.

## Verifikasi production `f9967f4`

**Status: belum lengkap, bukan GO.** Pemilik proyek mengonfirmasi pada 27 Desember 2026 bahwa pemasangan 26 Desember pukul 22.45 WIB dilakukan olehnya. Konfirmasi itu menjelaskan pemasangannya saja, bukan aktivitas tulis di INC-01.

| Pemeriksaan | Keadaan |
|---|---|
| Rilis dari `main`, migration, pemasangan, dan smoke test | ✅ [Run 51970101603](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/51970101603) |
| Versi yang berjalan dan database terhubung | ✅ `/api/v1/health` menjawab `f9967f4` |
| Izin tertulis untuk commit ini | ⬜ R2 |
| Isi database sesuai batas rilis terbatas | ⬜ Menunggu R1 |
| 10 migration dan 23 trigger, dibaca pemilik di Console | ⬜ |
| Login Super Admin berhasil, dan akun tidak terdaftar ditolak, sesudah PR #132 | ⬜ |
| C3: tombol impor dan ekspor tidak ada, dan kedua endpoint-nya ditolak | ⬜ |
| Galat dan CPU di Observability sejak pemasangan | ⬜ |

Baris yang belum terpenuhi dikerjakan pemilik proyek sesudah R1 diputuskan, supaya buktinya tidak tercampur.
