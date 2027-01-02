# Cloudinary: Pengaturan, Backup, dan Pemulihan

Keputusannya di [ADR-0014](../01-architecture/adr/ADR-0014-cloudinary-consultant-photos.md). 🟦 dikerjakan pemilik akun. **Jangan pernah mengirim API Secret ke chat, email, atau dokumen.**

## 1. Menyalakan di development

1. 🟦 Buat akun di [cloudinary.com](https://cloudinary.com/users/register_free) dengan email lembaga, paket **Free**, tanpa kartu kredit. Nyalakan verifikasi dua langkah bila tersedia.
2. 🟦 Cloudinary → **Settings → API Keys**. Catat **Cloud name**, **API Key**, dan **API Secret** di pengelola kata sandi.
3. 🟦 Cloudflare → **Workers & Pages** → `core-isec-dashboard-dev` → **Settings → Variables and Secrets** → **Add**, jenis **Secret**, tiga kali:

   | Nama | Isi |
   |---|---|
   | `CLOUDINARY_CLOUD_NAME` | Cloud name |
   | `CLOUDINARY_API_KEY` | API Key |
   | `CLOUDINARY_API_SECRET` | API Secret |

4. Sesudah versi yang memuat fitur ini terpasang: masuk sebagai konsultan uji → **Profil** → **Unggah foto**. Pakai gambar contoh, bukan foto orang.

Bila salah satu isian kosong, tombolnya tidak tampil dan bagian lain aplikasi tetap berjalan.

**Production** memakai akun Cloudinary lain dan belum boleh diisi tanpa izin tertulis. Aset setiap lingkungan juga terpisah folder: `mis-cic/development/` dan `mis-cic/production/`. Jangan menyalin secret antarlingkungan.

## 2. Mencabut akses dengan cepat

- **Mematikan fitur:** hapus `CLOUDINARY_API_SECRET` di Worker. Semua foto kembali menjadi inisial, dan datanya tetap ada.
- **Secret bocor:** buat API Key baru di Cloudinary, ganti dua secret di Worker, pastikan foto tampil, lalu hapus key lama. Alamat foto yang ditandatangani key lama seharusnya ikut ditolak; periksa dengan membuka satu alamat lama.

## 3. Backup dan pemulihan

Backup D1 **tidak memuat gambar**, hanya penunjuknya. Foto profil bisa diunggah ulang oleh pemiliknya, jadi tidak ada backup gambar tersendiri. Backup otomatis Cloudinary dibiarkan **mati**, karena foto yang dihapus orangnya akan tetap tersimpan di sana.

| Kejadian | Akibat | Tindakan |
|---|---|---|
| D1 dipulihkan ke keadaan lama | Foto yang diganti sesudahnya menunjuk berkas yang sudah dihapus; tampil inisial | Pemiliknya mengunggah ulang |
| D1 dipulihkan, dan ada foto yang lebih baru di Cloudinary | Berkasnya tidak dikenal D1 dan tidak akan dihapus otomatis | Bandingkan folder lingkungan itu di Media Library dengan `public_id` di `consultant_photos`, lalu hapus yang tidak tercatat |
| Akun Cloudinary hilang | Semua foto hilang; tampil inisial | Buat akun baru dan isi ketiga secret. Baris lama dilewati karena alamat dasarnya berbeda |
| Data production dimuat di lingkungan lain | Foto tidak tampil dan tidak dihapus, karena alamat dasarnya berbeda | Tidak ada |

## 4. Batas

Pemakaian dilihat di Cloudinary → **Dashboard**. Batas Free dan risikonya di ADR-0014. Jangan menyalakan paket berbayar atau add-on tanpa izin tertulis.
