# Sprint Dashboard-01: Dashboard Internal dan What's New

**Tujuan:** Beranda yang berguna untuk pekerjaan harian Tim Pusat, dan pemberitahuan fitur baru di header. Dokumen ini acuan sprint; daftar ujinya di [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md). Aturan mainnya di [GIT_WORKFLOW bagian 7 sampai 9](../05-development/GIT_WORKFLOW.md#7-pemeriksaan-menurut-risiko).

**Dimulai:** 27 Desember 2026 dari `development` `097bb7d`, atas permintaan pemilik proyek.

## Tugas

| Tugas | Pemilik | Branch | Risiko | Status |
|---|---|---|---|---|
| DSH-01 Dashboard internal (P4-15) | Claude | `feature/internal-dashboard` | Tinggi: hak akses dan data per kolom | **Integrated**, PR #135, `b807483`; [CI integrasi](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52017204032) lulus |
| DSH-02 Penyelarasan prototype: Agenda Terdekat, Perjalanan Klien, dan Expertise Konsultan | Claude | `feature/dashboard-prototype-alignment` | Tinggi: hak akses pada data gabungan | Pull Request dibuka |
| WNW-01 What's New dan integrasi header | Codex | `feature/whats-new` | Belum ditulis di Pull Request-nya | PR #136 dibuka, CI hijau; belum digabung |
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
| Expertise Konsultan | Donat dari konsultan yang bersedia dan tidak diarsipkan. Lebih dari tujuh digabung menjadi "lainnya" | `consultants.read` cakupan `all` |

- **Jenis agenda lain belum tampil di mana pun**, karena sumbernya belum ada: konsultasi dan rapat (Phase 8), tenggat pekerjaan (Phase 6), tenggat IBC dan QA (Phase 7), dan kegiatan umum (usulan [Agenda Management](IMPLEMENTATION_ROADMAP.md#usulan-agenda-management)). Setiap sumber nanti membawa izinnya sendiri.
- **Follow up saya tetap ada** di samping agenda, karena termasuk lingkup DSH-01. Bedanya: agenda memuat semua PIC.
- **Tanpa** migration, izin, atau dependency baru.
- **Pemakaian D1** bagian klien menjadi 1.068 baris pada 300 klien, dan 10.818 pada 3.300.

## Akhir sprint

Dimulai sesudah **semua** tugas Integrated. Berurutan:

- [ ] Tinjauan independen: DSH-01 dan DSH-02 oleh Codex, What's New dan favicon oleh Claude, beserta yang tertunda di R4.
- [ ] Regresi penuh lokal (`pnpm check`) pada commit akhir.
- [ ] Satu pemasangan development atas persetujuan pemilik proyek, lalu smoke test.
- [ ] [Batch UAT gabungan](BATCH_UAT_DASHBOARD_01.md), satu putaran perbaikan, dan uji ulang yang terdampak saja.

## Yang masih terbuka

Dipisahkan menurut pengaruhnya. Rincian utang teknis tetap di [TECHNICAL_DEBT](TECHNICAL_DEBT.md), dan syarat rilis di [EOR bagian 3](EARLY_OPERATIONAL_RELEASE.md#3-acceptance-criteria).

### Blocker rilis

Satu saja yang terbuka berarti pemasangan production berikutnya tetap **NO-GO**.

| # | Hal | Selesai bila | Pemegang |
|---|---|---|---|
| R1 | INC-01, aktivitas tulis di production | Pelaku, izin, dan jenis datanya diketahui, dan penahanannya diputuskan | Pemilik proyek |
| R2 | Izin untuk `f9967f4` | Ada izin tertulis. [Pengecualian rilis terbatas](../04-infrastructure/LIMITED_PRODUCTION_EXCEPTION.md) hanya untuk `7d0b29c` | Pemilik proyek |
| R3 | [Verifikasi production](#verifikasi-production-f9967f4) belum lengkap | Semua barisnya terpenuhi | Pemilik proyek |
| R4 | Tinjauan independen tanpa hasil yang tercatat: TD-24 (PR #129, #131), login (PR #132), log (PR #133), DSH-01, DSH-02, dan What's New | GO ditulis di Pull Request masing-masing | Codex; Claude untuk What's New |
| R5 | Sprint EOR-01 dan Dashboard-01 belum Verified | Batch UAT gabungan lulus | Bersama |
| R6 | TD-16, token Cloudflare | Token development diganti, dan token production punya masa berlaku. Paling lambat 25 Januari 2027 | Pemilik proyek |
| R7 | TD-18, sisa lintas tab dan perangkat | Diterima secara tertulis, atau diperbaiki | Pemilik proyek |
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
- [Agenda Management](IMPLEMENTATION_ROADMAP.md#usulan-agenda-management) untuk kegiatan umum komunitas, menunggu Q-46.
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
