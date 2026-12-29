# Audit Requirement, 29 Desember 2026

**Sumber:** daftar requirement hasil diskusi stakeholder 29 Desember 2026, dibandingkan dengan kode `b8c1737`. Status di sini menggambarkan commit itu saja; kemajuan sesudahnya ada di [rencana pengembangan](../06-planning/FAST_DEVELOPMENT_PLAN.md).

**Arti status:** Selesai · Sebagian · Tampilan saja · Belum ada · Klarifikasi (kebutuhannya belum cukup jelas).

**Pemeriksaan:** 2.081 test API dan 951 test web, build, lint, tipe, dan batas modul lulus. Uji lewat browser tidak dijalankan. Test hanya membuktikan bagian yang sudah ada.

## Ringkasan

| Modul | Selesai | Sebagian | Tampilan saja | Belum ada | Klarifikasi | Total |
|---|---:|---:|---:|---:|---:|---:|
| IAM | 5 | 0 | 0 | 0 | 1 | 6 |
| CL | 3 | 3 | 1 | 2 | 0 | 9 |
| CR | 0 | 2 | 0 | 3 | 1 | 6 |
| AS | 1 | 3 | 0 | 0 | 0 | 4 |
| SC | 0 | 1 | 0 | 2 | 1 | 4 |
| AT | 0 | 2 | 0 | 1 | 1 | 4 |
| DOC | 0 | 0 | 0 | 5 | 0 | 5 |
| REC | 0 | 0 | 0 | 3 | 1 | 4 |
| WF | 0 | 1 | 0 | 0 | 0 | 1 |
| **Total** | **9** | **12** | **1** | **16** | **5** | **43** |

9 dari 38 requirement yang bisa dinilai sudah selesai. Angka ini bukan ukuran usaha atau kesiapan production.

## Rincian

| ID | Requirement | Status | Bukti atau celah |
|---|---|---|---|
| IAM-01 | Mengatur hak akses | Selesai | Super Admin memilih peran; isi izin per peran lewat migration |
| IAM-02 | Super Admin | Selesai | `0002_identity.sql` |
| IAM-03 | Admin | Selesai | Dipadankan dengan Operasional (Q-54) |
| IAM-04 | Client/Member | Selesai | `0011_members.sql` |
| IAM-05 | Consultant | Selesai | `0002_identity.sql` |
| IAM-06 | Lead Consultant | Klarifikasi | **Diputuskan sebagai peran baru**; wewenangnya Q-60 |
| CL-01 | Pendaftaran member | Sebagian | Alurnya ada dan tertutup; teks persetujuan (Q-36) dan sakelar belum ada |
| CL-02 | Nama usaha | Sebagian | Kolom ada; member belum bisa mengisi |
| CL-03 | Nama owner | Selesai | Nama member, dan nama pemilik di data klien |
| CL-04 | Lokasi usaha | Sebagian | Provinsi, kota, kecamatan ada; alamat usaha belum bisa diisi |
| CL-05 | WhatsApp | Selesai | Profil member |
| CL-06 | Email dari Google | Selesai | Terkunci di profil |
| CL-07 | Gender | Belum ada | Q-61 |
| CL-08 | Akses layanan konsultasi | Tampilan saja | Beranda portal hanya memuat teks |
| CL-09 | Akses event | Belum ada | Q-69 |
| CR-01 | Referral/contact admin | Sebagian | Kontak publik dan sumber klien; dicatat manual |
| CR-02 | CIC Care Session | Klarifikasi | Q-62 |
| CR-03 | Melengkapi data | Sebagian | Pemeriksa kelengkapan ada, belum dipakai pengajuan |
| CR-04 | Formulir pengajuan | Belum ada | P4-14; 37 pertanyaan dalam 9 bagian, Q-70 |
| CR-05 | Tabel pengajuan | Belum ada | P4-14, Q-63 |
| CR-06 | Diteruskan ke Lead Consultant | Belum ada | Q-60 |
| AS-01 | Saran konsultan dan jadwal | Sebagian | Saringan hanya di Database Konsultan; pemilih di proyek mencari nama saja |
| AS-02 | Plotting oleh Lead Consultant | Sebagian | Super Admin dan Operasional bisa menunjuk tim proyek |
| AS-03 | Menghubungi konsultan | Selesai | Tombol WhatsApp di kartu konsultan |
| AS-04 | Konfirmasi kesediaan | Sebagian | Hanya status bersedia umum |
| SC-01 | Request jadwal ke client | Belum ada | Q-65 |
| SC-02 | Koordinasi jadwal | Belum ada | Q-65 |
| SC-03 | Agenda dan meeting umum | Sebagian | Agenda Beranda hanya memuat follow up; Q-46 |
| SC-04 | Agenda online, link wa.me | Klarifikasi | Q-69 |
| AT-01 | Meeting pre-assessment | Sebagian | Tahap CRM dan proyek assessment; rapatnya belum ada |
| AT-02 | Pengolahan data | Belum ada | Q-66 |
| AT-03 | OBDV | Klarifikasi | Q-66 |
| AT-04 | Presentasi final | Sebagian | Tahap CRM saja |
| DOC-01 | Unggah DOC/PDF | Belum ada | Bertentangan dengan Q-40; Q-67 |
| DOC-02 | Review semua file | Belum ada | Q-60 |
| DOC-03 | Feedback | Belum ada | – |
| DOC-04 | Revisi dengan keterangan file | Belum ada | – |
| DOC-05 | Approval | Belum ada | Q-67 |
| REC-01 | Tiga rekomendasi | Belum ada | Q-68 |
| REC-02 | "Bisnis dibenerin" | Klarifikasi | Q-68 |
| REC-03 | Diperbaiki pihak lain | Belum ada | Q-68 |
| REC-04 | Diperbaiki Core Isec | Belum ada | Proyek pendampingan masih ditolak server (Q-55) |
| WF-01 | Klien masuk sampai penjadwalan | Sebagian | Pencatatan manual Tim Pusat |

Fitur di luar daftar ini, misalnya CRM, follow up, delegasi, impor konsultan, dan Riwayat Aktivitas, tetap dipertahankan.
