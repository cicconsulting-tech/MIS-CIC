# Batch UAT Sprint Member dan Proyek

Dijalankan di `https://dev.coreisecconsulting.my.id` sesudah [STAGING_RUNBOOK bagian 7](../04-infrastructure/STAGING_RUNBOOK.md) selesai. Kriterianya di [SPRINT_MEMBER_PROJECT bagian 6](SPRINT_MEMBER_PROJECT.md). **Hanya data fiktif.** Hasilnya Lulus, Gagal, atau Belum bisa, dengan commit yang diuji.

🟩 pemilik proyek · 🟨 Claude

## Bisa diuji sekarang

| # | Langkah | Lulus bila | Kriteria | Hasil |
|---|---|---|---|---|
| V1 | 🟩 Masuk dengan akun internal lewat pintu Member, `/portal/masuk` | Ditolak dengan arahan ke pintu yang benar. Lewat pintu Internal tetap bisa | M1, M2 | |
| V2 | 🟩 Masuk lewat pintu Member dengan akun Google yang belum terdaftar, lalu buka `/portal/daftar` | Keduanya berakhir di halaman masuk Member. Pesannya pendaftaran tertutup, tanpa formulir | M12, M13, TD-28 | |
| V3a | 🟩 Buka menu Member sebagai Super Admin atau Operasional, lalu sebagai Marketing | Halaman terbuka dan menampilkan "Belum ada member". Urutan "Terbaru mendaftar" hanya ada bagi Tim Pusat, tidak bagi Marketing. QA dan Konsultan tidak punya menunya | M14 | |
| V5 | 🟩 Sebagai Operasional, buat proyek pra-assessment untuk klien Layak, pilih ketua, lalu tambah anggota | Kode `CIC-PRJ-2026-…` muncul. Konsultan yang tidak bersedia tidak bisa dipilih. Selalu ada satu ketua | P2, P11 | |
| V6 | 🟩 Sebagai konsultan anggota proyek, buka Proyek Saya sebelum ada delegasi | Hanya proyeknya yang tampil, tanpa nama usaha dan nama proyek. Lihat data menjawab belum ada data | P3, P9 | |
| V7 | 🟩 Beri delegasi satu kelompok, buka sebagai konsultan, lalu cabut dan muat ulang | Hanya kelompok itu yang tampil, lalu hilang sesudah dicabut | P4, P14 | |
| V7b | 🟩 Beri lagi delegasi. Ganti peran konsultan itu, lalu kembalikan | Datanya tetap tertutup sampai delegasi diberikan ulang | P14 | |
| V7c | 🟩 Buka data klien dan biarkan lima menit | Tertutup sendiri dengan keterangan | P4 | |
| V8 | 🟩 Lihat tahap kliennya di CRM sebelum dan sesudah proyek ditutup | Tidak berubah | P5 | |
| V9 | 🟩 Buka Member, Proyek, dan Proyek Saya di HP dan laptop. Di dua tab, ganti akun di tab kedua, lalu pakai tab pertama | Rapi. Data akun lama tidak tampil dan tidak ada yang tersimpan atas namanya | U1, M6 | |
| V10 | 🟩 Coba buat proyek untuk klien yang belum Layak | Tidak bisa dipilih | P6 | |
| V12 | 🟩 Sebagai Super Admin, buka Riwayat Aktivitas sesudah V7 | Pembukaan data dan perubahan delegasi tercatat, tanpa isi data dan alasan | P8 | |
| R1 | 🟩 Buka Beranda, Konsultan, Klien, CRM, Pengguna, dan Profil | Seperti sebelumnya | Regresi | |

## Belum bisa diuji

| # | Isi | Menunggu |
|---|---|---|
| V3b | Kolom Marketing dengan member sungguhan di daftar | Pendaftaran tertutup, jadi belum ada member. Butuh data contoh fiktif yang disetujui pemilik proyek |
| V4 | Menonaktifkan member mengakhiri sesinya | Sama |
| V2b | Pendaftaran lengkap: persetujuan, Turnstile, dan profil | Teks persetujuan, Q-59, dan kunci Turnstile |
| V11 | Salinan tim ke proyek pendampingan | P6-04, Q-55 |

## Pemantauan 24 jam pertama

| Kapan | Siapa | Apa | Bertindak bila |
|---|---|---|---|
| Segera, 10 menit, dan 1 jam | 🟨 | `/api/v1/health` dan `pnpm smoke https://dev.coreisecconsulting.my.id development` | Kurang dari 8 lulus, atau versinya bukan commit pemasangan |
| Sesudah UAT | 🟦 | **core-isec-dashboard-dev → Observability**: galat 5xx dan *Exceeded CPU Time Limits* | Ada galat 5xx yang berulang |
| Hari berikutnya | 🟦 | **D1 → core-isec-dev → Metrics**: baris dibaca | Di atas 500.000 baris sehari. Kuotanya dipakai bersama production |
