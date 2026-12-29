# Sprint LP-01 — peningkatan landing page

**Status:** sprint **selesai** 29 Desember 2026: implementasi lengkap, QA independen GO, UAT PASS, dan **Integrated** di `development` lewat [PR #179](https://github.com/coreisecconsulting/MIS-CIC/pull/179). **Belum Deployed, Verified, atau Released** · **Risiko:** rendah (tampilan publik, tanpa API, data, atau izin)

Landing page yang ada ditingkatkan bertahap mengikuti gambar acuan pemilik proyek (privat, di luar repository). Tanpa perubahan backend, database, dependency, token desain, atau WAF. Endpoint `GET /public/landing` ditunda.

## Penutupan sprint

| Hal | Hasil |
|---|---|
| Kandidat yang disetujui (head PR #179) | `5ff88fe97c4a75a69ed9e6375bef523877a96895` |
| Penggabungan di `development` | `3c81b3ec58274ab98f6d11d7ff57b08333f7eed5`, isinya sama dengan kandidat |
| Regresi penuh di [CI PR](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52470203031) | 3.233 lulus, 0 gagal: API 2.064, web 951, skrip 218 |
| [CI sesudah digabung](https://github.com/coreisecconsulting/MIS-CIC/actions/runs/52470597821) | Lulus |
| QA independen (Codex) | GO untuk kandidat |
| LP04-01, kontras judul Hero | Ditutup. Minimal 5,18:1, target 4,5:1 |
| LP04-D01, area klik media sosial | Ditutup. 248 pengukuran independen, tumpang tindih 0 px |
| UAT akhir | PASS, disetujui pemilik proyek pada pratinjau lokal |

**NOT TESTED:** Firefox dan Safari, HP fisik, Lighthouse, landing baru di lingkungan yang sudah dipasang, dan akun Instagram tujuan (perlu login).

**Sprint selesai bukan berarti siap rilis.** Landing baru belum dipasang di development maupun production; `DEPLOY_STAGING` dan `DEPLOY_PRODUCTION` tetap `false`. `development` sudah berubah sejak kandidat rilis `69d62b4`, jadi kandidat rilis berikutnya harus ditetapkan ulang dari `development` terbaru dan melewati semua syarat rilisnya sendiri.

## Aturan isi

- Halaman biasa memakai `content.ts`; mode demo (`vite --mode demo`) memakai `fixtures/preview.ts`. Keduanya berbentuk `LandingContent`, dan bagian tanpa data tidak digambar.
- Angka Hero dan Dampak berasal dari satu tempat, `statistics.ts`. `null` berarti belum disetujui dan tidak tampil.
- Peta, ranking, dan daftar konsultan dihitung dari `consultants.people`. Di demo jumlahnya sama dengan angka Hero dan Dampak (40 konsultan, 13 provinsi), dijaga `preview.test.tsx`. Di data sungguhan direktori hanya memuat konsultan yang setuju tampil, jadi bisa lebih kecil daripada angka ringkas; ranking menyebut "dihitung dari profil di direktori ini".
- Kontak di bagian Kontak dan footer berasal dari satu data, `contact.ts`, untuk halaman biasa dan mode demo. Dikonfirmasi pemilik CORe ISEC 29 Desember 2026: WhatsApp, email, website, alamat kantor, Instagram, dan YouTube. Facebook, X, jam layanan, dan baris Konsultan tidak dipakai. Tanpa label "Aktif", karena tidak ada yang membuktikan statusnya.
- Angka, klaim, mitra, testimoni, dan profil konsultan (Q-04) hanya ada di mode demo. Data contoh tidak ikut build produksi.
- Pendaftaran member dan pengajuan konsultasi tetap ditulis belum dibuka.

## Catatan tata letak

- **LP04-D01:** kolom media sosial di kartu kontak ditentukan ruang di kartunya, bukan lebar layar. Scrollbar 15 px menyempitkan kartu tanpa mengubah breakpoint, sehingga area klik sempat bertumpuk di 421–426 px. Diperiksa di Chrome dengan scrollbar pada 62 lebar per mode: setiap lebar 400–450 px, ditambah 320, 375, 768 sampai 1920 px.
- Pemeriksaan lebar layar dilakukan dengan scrollbar tampil, karena itu keadaan browser Windows.

## Pembagian file

Jalur relatif terhadap `apps/web/src/features/landing/`.

| Pemilik | File |
|---|---|
| Claude (integrator) | `LandingPage.tsx`, `content.ts`, `landing.types.ts`, `statistics.ts`, `contact.ts`, `styles.ts`, `fixtures/preview.ts`, `landing.test.tsx`, `preview.test.tsx`, semua `components/` lain, atom `Brand`, dokumen ini |
| Codex | `components/ImpactSection/`, `components/ConsultantSection/`, `components/Chip/`, `assets/` |

Siapa pun yang butuh perubahan di file pihak lain memintanya lewat pemiliknya. Codex bekerja di `feature/landing-lp-01-data`; Claude menggabungkannya ke `feature/landing-lp-01`, lalu satu Pull Request ke `development`.

## Selesai bila

- [x] Tampilan mendekati gambar acuan di HP, tablet, dan desktop, tanpa gulir mendatar.
- [x] Bisa dipakai dengan keyboard; teks memenuhi kontras 4,5:1.
- [x] Build produksi tidak memuat data contoh, dan halaman biasa tidak memanggil API.
- [x] Tampilan dashboard internal tidak berubah.
- [x] Regresi penuh sesudah integrasi, tinjauan silang GO, dan CI hijau.
