# Batch UAT Gabungan: Dashboard-01 dan sisa M1

**Status:** disiapkan 27 Desember 2026, **belum dijalankan** · **Lingkungan:** development, data fiktif, sesudah satu pemasangan yang memuat semua tugas [Sprint Dashboard-01](SPRINT_DASHBOARD_01.md)

Satu-satunya daftar yang dijalankan di akhir sprint. Sisa [Batch UAT M1](BATCH_UAT_M1.md) dipindahkan ke sini; dokumen itu tinggal menjadi catatan hasil di `0e289db`.

## 1. Sebelum mulai

- [x] DSH-01, DSH-02, WNW-01, dan UIF-01 Integrated dengan CI hijau, dan tinjauan independennya GO.
- [x] TD-26 (PR #144) mendapat GO independen.
- [x] Runner mengirim `X-Expected-Actor` di setiap GET.
- [x] Regresi penuh lokal (`pnpm check`) lulus pada commit yang akan dipasang: `5d8ff6a`.
- [ ] [Pemeriksaan sebelum memasang](SPRINT_DASHBOARD_01.md#sebelum-memasang) lengkap. Tidak ada migration baru sejak `0010`.
- [ ] Pemilik proyek menyetujui pemasangannya. `/api/v1/health` menyebut commit itu, dan smoke test lulus 8 dari 8.

**Commit yang diuji:** `22f0af5` untuk hasil yang menyebutnya, lalu `e73e1b1` untuk sisanya. PR #147 di antaranya hanya mengubah `/me`, kueri sesi, header, dan Keluar; yang terdampak (U6 dan U14) dijalankan di `e73e1b1`.

## 2. Bagian otomatis (runner, data fiktif)

| # | Skenario | Lulus bila | Menggantikan | Hasil |
|---|---|---|---|---|
| U1 | Super Admin, Manajemen, Operasional, dan Marketing membuka Beranda, papan CRM, Data Klien, dan Database Konsultan | Klien baru, konversi, belum di-follow up, terlambat, jumlah per tahap, dan konsultan bersedia sama di semua layar | G1; tampilan angka CRM | |
| U2 | QA: Beranda saat memuat dan sesudahnya, serta jawaban API-nya | Tidak ada isi, angka, atau judul follow up maupun agenda | G2 | Lulus di `22f0af5` |
| U3 | Konsultan: Beranda, dan `/api/v1/dashboard/summary` dipanggil langsung; ulangi tanpa login | Hanya aksi cepat; API 403; tanpa login 401 | G3 | Lulus di `22f0af5` |
| U4 | Klien "UAT M1 F2", yang jatuh tempo 26 Desember, dan satu follow up baru yang jatuh tempo hari ini, dibuka oleh PIC-nya | Yang lama "Terlambat" di rincian, CRM, dan Follow up saya, dan "Lewat tenggat" di Agenda; yang baru "Hari ini" di keduanya | F2, G4 | |
| U5 | Selesaikan follow up dari U4 lewat tautan di Beranda, lalu kembali ke Beranda | Hilang dari daftar, dan angkanya berkurang | G5 | |
| U6 | Selagi Beranda terbuka: cabut `clients.notes.read`; lalu ganti akun di tab lain, dua arah (QA ke Marketing, dan sebaliknya), dan kembali ke tab pertama. Ulangi pergantian akunnya di CRM, rincian klien, Database Konsultan, Pengguna, Riwayat Aktivitas, dan Perangkat (TD-26) | Data lama tidak tersisa, dan isi akun baru tidak pernah tampil di bawah nama akun lama (H1); panel What's New tertutup, dan status dibacanya milik akun yang baru | G6, W1 | **Belum lulus.** Pergantian akun dua arah menunggu dua login Google manual. Pencabutan izin dengan jawaban tertahan lulus di `22f0af5` |
| U7 | Tekan setiap tahap, expertise, baris agenda dan follow up, serta setiap aksi cepat | Halaman dan saringannya benar | G7 | |
| U8 | Beranda saat jaringan putus, lalu **Coba lagi**; dan di 375, 900, dan 1280 px | Pesannya jelas dan bisa dicoba lagi; aksi cepat tetap ada; tanpa gulir mendatar, termasuk header dengan ikon What's New | G8; D6 di layar kecil | |
| U9 | What's New: buka, baca, muat ulang, dan tutup dengan Escape; QA membukanya juga | Penanda belum dibaca hilang dan tetap hilang; fokus kembali ke ikon; QA tidak melihat catatan tentang follow up | W1 | |
| U10 | Agenda: follow up milik PIC lain besok, 10 hari lagi, dan 11 hari lagi; dibuka sebagai Manajemen | Dua yang pertama tampil di harinya dengan nama PIC; yang ketiga tidak. Tidak ada jenis kegiatan lain | Baru, DSH-02 | |
| U11 | Expertise: bandingkan donat dengan Database Konsultan; ubah satu konsultan menjadi tidak bersedia | Setiap angka sama dengan daftar tersaring dan ikut berkurang; semua kategori ditambah Lainnya sama dengan jumlah penetapan; warna donat tampil | Baru, DSH-02 | |
| U12 | Buka aplikasi sebelum pemasangan, biarkan tabnya, lalu buka menu lain sesudah pemasangan | Tampil pesan untuk memuat ulang halaman, tanpa data dan tanpa permintaan berulang; sesudah dimuat ulang normal | Baru, TD-26. Tab dibuka **sebelum** pemasangan | Belum diuji dengan tab lama sungguhan. Tab `22f0af5` ke `e73e1b1` lulus, tetapi versi itu sudah memuat TD-26 |
| U13 | Setiap peran membuka semua menunya, satu rincian klien, dan satu rincian konsultan; Operasional membuka formulir tambah klien dan konsultan. Di CRM: **Muat lagi** sampai 50, lalu ganti akun selagi **Muat lagi** tertahan | Semua data dan pilihannya tampil sesuai peran, tanpa pesan memuat ulang; jawaban akun lama tidak tampil | A1, A7, serta bagian membaca dari M2, D3, dan D4, karena TD-26 mengubah cara membaca | Lulus di `22f0af5` pada cakupan yang diuji Codex; pergantian akunnya di U6 |
| U14 | Sesudah UIF-02 terpasang: Keluar dari menu samping di desktop dan dari menu akun di HP; ubah peran satu akun lalu kembali ke tabnya | Kembali ke halaman masuk, dan tombol Kembali tidak menampilkan data; peran di bawah nama mengikuti perubahan | Baru, UIF-02 | Lulus di `e73e1b1`, 27 Desember 2026 |

## 3. Bagian pemilik: satu sesi browser dan Cloudflare

| # | Skenario | Lulus bila | Menggantikan | Hasil |
|---|---|---|---|---|
| O1 | Login Google: akun yang sudah tertaut; akun baru dengan email Gmail atau Workspace; akun tidak terdaftar; akun nonaktif; dan, bila ada, akun baru dengan email selain keduanya | Dua yang pertama masuk. Sisanya ditolak, dan alasannya ada di Riwayat Aktivitas tanpa email. Tanpa akun untuk yang terakhir, tulis "hanya dibuktikan test" | D1, perlu diulang karena PR #132 | Sebagian: login Super Admin yang tertaut berhasil. Akun lain dan penolakan belum diuji |
| O2 | Favicon di halaman depan, halaman masuk, dashboard, dan halaman tidak ditemukan, di jendela penyamaran; sekali juga di Safari atau iPhone bila ada | Logo yang benar di semuanya | I1 | |
| O3 | Console `core-isec-dev`: perintah [langkah 1.9](../04-infrastructure/DEVELOPMENT_VERIFICATION_PLAN.md#1-pemasangan) | Ditolak dengan `crm_stage_is_fixed`. Bila diterima, berhenti dan jangan menghapus barisnya | D7 (1.9) | |
| O4 | Observability sejak pemasangan ini, sesudah bagian 2 dijalankan: p95 CPU per endpoint, termasuk `/dashboard/summary` dan `/crm/board` | p95 di bawah 10 ms; tidak ada galat baru atau *Exceeded CPU Time Limits*. P99 sebelumnya 18 ms, jadi baca per endpoint | D8, G9, E7 | |
| O5 | Pada sesi yang sama: baris D1 yang dibaca satu pembukaan Beranda, dan alamat callback login di catatan | Memenuhi P2 di bagian 5; `code` dan `state` dari Google tidak tampil. Bila ada `http.unhandled`, isinya hanya kategori, metode, pola route, status, dan ID | Baru, karena PR #133 | |

## 4. Bagian pemilik: satu sesi HP sungguhan

| # | Skenario | Lulus bila | Menggantikan | Hasil |
|---|---|---|---|---|
| H1 | Beranda, What's New, lalu satu follow up dari Beranda: jadwalkan dan selesaikan | Tidak ada gulir mendatar; semua tombol bisa ditekan | G8, sebagian D6 | |
| H2 | Cari konsultan, buka rinciannya; ubah ketersediaan di Profil Saya; tambah dan ubah satu klien; tekan **Maju** di CRM | Sama | D6, D7 (3.6) | |

## 5. Acceptance criteria dashboard (DSH-01 dan DSH-02)

"Test" berarti dibuktikan CI dan **tidak diulang** di UAT. Nama berkasnya: [A] `dashboard.integration.test.ts`, [B] `client-summary.test.ts`, [C] `home.test.tsx`, [D] `home-account.test.tsx`.

| # | Kriteria | Bukti |
|---|---|---|
| **RBAC** | | |
| R1 | Tanpa login 401. Tanpa `clients.read` maupun `consultants.read` cakupan `all`, termasuk Konsultan: 403, tanpa angka. Salah satunya cukup, dan hanya membuka bagiannya | Test [A], [C]; U3 |
| R2 | Setiap bagian mengikuti izinnya sendiri. Yang tidak dimiliki tidak dibaca dari D1 dan tidak ada di jawaban, bukan nol | Test [A], [B] |
| R3 | QA tidak menerima isi, angka, atau petunjuk follow up, juga bila ia PIC-nya | Test [A], [C]; U2 |
| R4 | Tidak ada kontak, keuangan, atau catatan di jawaban peran mana pun; jawabannya `no-store` | Test [A] |
| R5 | Izin dicabut atau akun berganti membuang data lama dan jawaban yang terlambat dari layar dan memori | Test [C], [D]; U6 |
| R6 | Pembuka layar yang berbeda dari yang masuk ditolak 409 sebelum ringkasan dibaca, dan tidak diulang atas nama akun lain | Test [A], [D]; U6 |
| **Statistik** | | |
| S1 | Angka klien sama dengan papan CRM: minggu mulai Senin 00.00 WIB (Q-42), dan konversi menurut PHASE_4_PLAN 2E | Test [A], [B]; U1 |
| S2 | Semua tahap tampil menurut urutannya, termasuk Selesai dan Tidak lanjut; arsip tidak dihitung | Test [A], [C] |
| S3 | Tanpa klien, konversi tampil "–", bukan 0% | Test [C] |
| S4 | Konsultan bersedia dan totalnya sama dengan Database Konsultan | Test [A]; U1 |
| S5 | Expertise dihitung per penetapan konsultan yang bersedia dan tidak diarsipkan. Pembaginya semua penetapan; tujuh kategori dan Lainnya; yang nonaktif ditandai; jumlah orang terpisah | Test [A], [C]; U11 |
| **Agenda** | | |
| A1 | Tanpa `clients.notes.read`, agenda tidak dibaca dan tidak ada di jawaban atau layar | Test [A], [C]; U2 |
| A2 | Lewat tenggat, hari ini, dan mendatang sampai 10 hari, menurut WIB; berurut tanggal | Test [A], [B], [C]; U4, U10 |
| A3 | Paling banyak 5, 10, dan 10, dengan jumlah sebenarnya | Test [A], [C] |
| A4 | Hanya jenis yang punya sumber data yang disebut; tanpa data contoh | Test [C]; U10 |
| A5 | Jadwal klien yang selesai, tidak lanjut, atau diarsipkan tidak tampil | Test [A] untuk arsip; F7 di M1 untuk lainnya |
| **Follow up** | | |
| F1 | "Follow up saya" hanya yang PIC-nya pengguna itu, diambil dari sesi | Test [A] |
| F2 | "Hari ini" dan "Terlambat" berganti tepat 00.00 WIB; yang akan datang tidak tampil | Test [A], [B]; U4 |
| F3 | Yang selesai atau dihentikan tidak tampil dan tidak dihitung | Test [A] untuk yang dihentikan; U5 untuk yang selesai |
| F4 | Dua angka dan satu pintasan ke yang paling lama lewat tenggat, atau yang hari ini bila tidak ada; bukan daftar | Test [A], [C] |
| **Tampilan** | | |
| T1 | Keadaan memuat, kosong, dan gagal jelas; aksi cepat tetap ada saat ringkasan gagal | Test [C]; U8 |
| T2 | Tanpa gulir mendatar di 375, 900, dan 1280 px; sasaran sentuh paling kecil 44 px | Chrome lokal; U8, H1 |
| T3 | Aksi cepat memakai izin yang sama dengan menunya | Test [C]; U7 |
| **Performa D1** | | |
| P1 | Satu permintaan per pembukaan, tanpa pemuatan berkala. Klien dibaca dalam satu batch, tanpa query per baris | Test [A], [C] |
| P2 | Baris dibaca paling banyak 4 per klien yang tidak diarsipkan, ditambah 100. **Batas ini usulan.** Bagian konsultan: paling banyak 15 per konsultan, ditambah 100. Terukur lokal: 1.041 pada 300 klien, dan sekitar 6.800 pada 500 konsultan | O5 |
| P3 | Follow up pribadi dan agenda dicari lewat index dan berhenti di batasnya | Test [A] |
| P4 | p95 CPU di bawah 10 ms | O4 |

## 6. Yang tidak diulang

Sudah lulus di Batch UAT M1, dan aturan serta penulisan yang diujinya tidak berubah dari `0e289db` sampai `5d8ff6a`. TD-26 mengubah **semua pembacaan** di antaranya, hanya dengan menambah pemeriksaan pembuka layar. Karena itu bagian membacanya diulang lewat U6 dan U13, dan sisanya tetap berlaku. Diperiksa lagi bila commit akhirnya berubah.

| Skenario M1 | Alasan |
|---|---|
| A2 sampai A6, B1 sampai B6 | Aturan papan dan perpindahan tidak berubah. Di `CrmPage.tsx` hanya letak pemformat konversi yang dipindah; tampilannya dicek U1. A1 dan A7 pindah ke U13 |
| C1, C2 | PR #133 hanya mengubah isi catatan galat, bukan jawabannya |
| F1, F3 sampai F7 | Aturan dan penyimpanan follow up tidak berubah, selain letak pemformat tanggal. F4 lulus lagi di `097bb7d`, dan diulang sebagian oleh U2. Rinciannya dibaca lagi di U5 dan U6 |
| M1, M2, D2 sampai D5, D7 (3.5, 3.7) | Penyimpanan dan izinnya tidak berubah. 3.7 lulus lagi di `097bb7d`. Bagian membacanya dicek U13, dan penolakan Konsultan di U3 |

**C3** (impor dan ekspor ditolak di production) bukan bagian development; ada di [pemeriksaan production](SPRINT_DASHBOARD_01.md#verifikasi-production-8b4188e).

## 7. Hasil

Berhenti dan laporkan bila ada data yang tampil untuk peran yang tidak berhak. Temuan lain dicatat, diperbaiki dalam satu putaran, dan hanya skenario yang terdampak yang diulang.

**Lulusnya bagian 2 sampai 4 membuat Sprint Dashboard-01 dan Sprint EOR-01 Verified**, bila tinjauan independennya juga GO dan sisa TD-18 sudah diputuskan. Itu bukan izin rilis.
