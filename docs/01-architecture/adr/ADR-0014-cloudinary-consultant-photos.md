# ADR-0014: Foto profil konsultan di Cloudinary

**Status:** accepted, diputuskan pemilik proyek 3 Januari 2027 · **Lingkup:** hanya foto profil konsultan. Dokumen assessment, akad, dan OBDV tidak termasuk; penyimpanannya diputuskan tersendiri.

## Keputusan

- Cloudinary Free menyimpan gambarnya. D1 hanya menyimpan penunjuk di `consultant_photos`: `asset_id`, `public_id`, alamat dasar, ukuran, dan status. Tidak ada isi gambar dan tidak ada alamat bertanda tangan.
- Browser memotong foto menjadi 320 × 320 piksel, lalu mengirimnya langsung ke Cloudinary dengan izin yang ditandatangani Worker. Berkas tidak pernah lewat Worker.
- Gambarnya bertipe `authenticated`. Alamat lihatnya dibuat saat menjawab pengguna yang sudah lolos pemeriksaan izin.
- Aplikasi memakai port `MediaStorage` (`kernel/media-storage.ts`). Adapter-nya `platform/media/cloudinary.ts`, dengan `fetch` dan Web Crypto, tanpa SDK atau dependency baru.
- Tanpa ketiga secret, fiturnya tertutup dan inisial yang tampil. Jadi production tetap tertutup sampai sengaja diatur.

## Alur

1. `POST /me/consultant-profile/photo/uploads`: memeriksa izin dan pemilik dari sesi, mencatat baris `pending`, lalu mengembalikan izin unggah. Paling banyak 10 per jam per konsultan.
2. Browser mengirim berkasnya. Tanda tangan mengunci nama, tipe `authenticated`, format JPG, PNG, atau WebP, larangan menimpa, dan pengolahan menjadi JPEG 320 × 320.
3. `PUT /me/consultant-profile/photo`: Worker **menanyakan langsung** ke Cloudinary; jawaban browser tidak dipercaya. Format, ukuran, dan tipe yang tidak cocok ditolak dan dihapus.
4. Foto lama dan unggahan yang tidak selesai dihapus sesudah setiap perubahan foto, delapan per kali. Yang gagal dicoba lagi pada perubahan berikutnya. Tidak ada cron.

Ini pengecualian dari pola outbox: penghapusannya diantrekan di `consultant_photos` sendiri, dan konfirmasinya memang harus menunggu jawaban Cloudinary.

## Batas Free Plan, diperiksa 3 Januari 2027

| Hal | Batas | Akibat |
|---|---|---|
| Kuota | 25 kredit per bulan; satu kredit berarti 1.000 transformasi, 1 GB simpanan, atau 1 GB pengiriman | Foto sekitar 30 KB. Seribu foto sekitar 30 MB |
| Admin API | 500 permintaan per jam | Satu per konfirmasi |
| Alamat bertanda tangan | Tersedia, **tetapi tidak punya masa berlaku** | Lihat risiko |
| Alamat dengan masa berlaku (token) | Hanya paket Advanced | Tidak dipakai |
| Akun | Satu akun, tiga pengguna | Production butuh akun Cloudinary tersendiri |

Yang terjadi bila kuotanya habis tidak disebut di halaman yang diperiksa. Di aplikasi, foto yang gagal dimuat diganti inisial.

Sumber: [harga](https://cloudinary.com/pricing), [akses media](https://cloudinary.com/documentation/control_access_to_media), [tanda tangan API](https://cloudinary.com/documentation/authentication_signatures), [tanda tangan alamat](https://cloudinary.com/documentation/delivery_url_signatures), [batas Admin API](https://cloudinary.com/documentation/admin_api).

## Risiko yang diterima

- **Alamat foto yang sudah disalin tetap bisa dibuka** sampai fotonya diganti atau dihapus, walau izin orang itu sudah dicabut. Alamatnya tidak bisa ditebak, tidak dikirim lewat `Referer`, dan hanya ada di jawaban `no-store`. Setiap foto memakai nama baru, jadi mengganti foto mematikan alamat lama sesudah salinan di jaringan Cloudinary ikut terhapus, biasanya dalam hitungan menit.
- **Batas 2 MB dan jenis berkas asal diperiksa di browser.** Cloudinary tidak punya batas byte di izin unggah. Karena itu hasilnya selalu diolah ulang dan diperiksa Worker.
- **Data pribadi keluar ke pihak ketiga.** Sebelum dibuka di production, pemberitahuan privasi dan dasar persetujuannya perlu diputuskan bersama penasihat hukum.

## Pilihan lain

R2 menagih kelebihan dan membutuhkan metode pembayaran. Isi gambar di D1 dilarang aturan arsitektur. Melewatkan setiap foto lewat Worker menutup risiko alamat yang disalin, tetapi satu halaman daftar menjadi puluhan permintaan Worker; bisa dipilih nanti tanpa mengubah data.
