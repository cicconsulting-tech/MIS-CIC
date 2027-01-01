# UI Engineering Standards

Panduan implementasi dan penerimaan untuk perubahan yang memengaruhi tampilan atau interaksi web.
Agen atau pengembang yang mengerjakan PR bertanggung jawab menjalankan pemeriksaan visual di browser,
menilai tangkapan layar, dan memperbaiki temuan dalam scope sebelum menyatakan pekerjaan UI selesai.

## Acuan desain dan implementasi

- Gunakan [UI Design System](../07-prototype/UI_DESIGN_SYSTEM.md) untuk token, tipografi, breakpoint,
  pola yang disetujui, dan acuan prototipe. Ikuti Tailwind dan token proyek. Gunakan warna dan keluarga
  huruf yang sudah ditetapkan di sana.
- Cari komponen di [Component Inventory](../07-prototype/COMPONENT_INVENTORY.md) dan ikuti
  [resep pemakaian komponen](FEATURE_RECIPE.md#4-komponen-yang-sudah-tersedia). Pertahankan Hybrid
  Atomic Design. Bila perubahan hanya dibutuhkan satu fitur, gunakan komposisi atau varian yang
  terbatas pada fitur itu. Bila perbaikan menyentuh komponen bersama, periksa juga layar pemakai lain
  yang mewakili varian dan keadaan terdampak.
- Tetapkan layar, alur, keadaan, dan komponen bersama yang terdampak sebelum mengedit. Bandingkan hasil
  dengan baseline dan acuan visual yang disetujui. Perubahan pada desain yang telah disetujui mengikuti
  scope pemilik. Perubahan presentasi mempertahankan perilaku, validasi, izin, dan makna teks bisnis.

## Responsif dan kriteria penerimaan visual

Mulai dari ukuran sempit, lalu tambah kolom atau jarak ketika ruangnya cukup. Gunakan breakpoint
yang berlaku pada permukaan UI itu. Lebar pengujian di bawah adalah ukuran viewport, bukan token
breakpoint baru.

| Area | Lulus bila |
|---|---|
| Layout | Dokumen tidak bergulir mendatar. Isi panjang, label, alamat email, dan status tetap terbaca. Komponen dengan gulir mendatar yang memang didesain, seperti kanban, membatasi gulir pada komponen dan menjaga kontrolnya dapat dijangkau. |
| Form | Di layar sempit alur isian utama satu kolom. Label, bantuan, pesan validasi, dan aksi utama terbaca. Isian dan tombol mengikuti ukuran sentuh dalam design system. Pada formulir bertahap, posisi tahap dan pilihan maju, kembali, atau batal dapat ditemukan. |
| Navigasi | Rute aktif terlihat dan dapat dikenali tanpa mengandalkan warna saja. Tautan, dropdown, dan tindakan akun tetap dapat dijangkau. Sidebar atau menu ringkas tidak menutupi aksi penting. |
| Dialog dan pesan | Dialog muat dalam viewport atau isinya dapat digulir. Tombol konfirmasi dan batal dapat dijangkau. Periksa fokus masuk, Escape, dan pengembalian fokus sesuai pola komponen. Toast, pesan gagal, loading, dan empty state terbaca tanpa menutupi tindakan utama. |
| Hierarki dan aksesibilitas | Judul, konten, status, dan aksi mengikuti hierarki visual yang konsisten. Periksa kontras, fokus keyboard yang terlihat, dan pembungkusan teks pada contoh isi panjang. Consent ditampilkan lengkap, dengan tindakan dan konsekuensi yang jelas. |
| Desktop dan pemakai bersama | Susunan desktop tetap layak dan sesuai acuan yang disetujui. Periksa layar pemakai bersama yang terdampak pada lebar sempit dan desktop, termasuk layar internal bila komponennya dipakai di sana. |

## Inspeksi browser dan bukti screenshot

1. Jalankan aplikasi lokal atau preview yang diizinkan memakai data fiktif dan peran yang mewakili
   pengguna. Bila perubahan memperbaiki tampilan yang sudah ada, ambil baseline sebelum mengedit.
   Gunakan fixture dan keadaan yang sama pada perbandingan.
2. Buka rute terdampak pada **360, 390, 768, dan 1440 px**. Periksa juga di sekitar breakpoint bila
   perilaku berubah tepat pada batas itu. Untuk perubahan kecil, batasi jumlah skenario pada keadaan
   yang relevan, dengan alasan cakupannya dicatat di PR.
3. Jalankan interaksi, termasuk alur utama dan keadaan alternatif yang relevan. Contohnya input panjang,
   loading, kosong, gagal, dialog, dan navigasi dengan keyboard. Ukur overflow dokumen dan lihat
   langsung bagian yang tersembunyi di bawah lipatan, overlay, atau lembar bawah.
4. Ambil screenshot layar utama dan keadaan yang membuktikan perubahan. Gunakan viewport, fixture,
   dan posisi gulir yang konsisten untuk sebelum dan sesudah. Buka gambarnya dan nilai terhadap
   kriteria di atas. Screenshot yang terpotong pada area penting perlu dilengkapi dengan tangkapan
   keadaan atau bagian tersebut.
5. Perbaiki temuan dalam scope dan ulangi pemeriksaan terdampak. Di PR, catat SHA, rute, peran,
   viewport, skenario, hasil, dan tautan bukti yang dapat diakses peninjau. Nyatakan bila layanan
   seperti Google atau Turnstile memakai simulasi, serta bagian yang masih memerlukan verifikasi nyata.
   Gunakan data fiktif. Publikasi aset mengikuti
   [panduan privasi prototipe](../07-prototype/PROTOTYPE_PRIVACY_REVIEW.md).

Pemeriksaan visual adalah bagian dari pekerjaan agen sebelum penyerahan PR. Test komponen dan CI
tetap mengikuti [strategi pengujian](TESTING_STRATEGY.md) dan [alur Git](GIT_WORKFLOW.md).
UAT pemilik dipakai untuk penerimaan bisnis dan skenario lingkungan nyata yang memang memerlukannya.
Pemeriksaan responsif, perbandingan screenshot, dan regresi visual lokal diselesaikan oleh agen.

## UI Definition of Done

- [ ] Alur utama dan keadaan terdampak memenuhi kriteria penerimaan visual.
- [ ] Agen telah menjalankan interaksi di browser pada viewport yang ditetapkan dan meninjau
  screenshot. Temuan dalam scope diperbaiki dan diperiksa kembali.
- [ ] Layar desktop dan pemakai komponen bersama yang relevan sudah diperiksa.
- [ ] PR mencantumkan bukti visual dan batas verifikasi, termasuk simulasi atau skenario yang belum
  bisa dibuktikan. Jika pemeriksaan material terblokir, status UI masih belum selesai.
- [ ] Test terarah dan required CI memenuhi aturan repository. Status audit, CI, dan UAT dilaporkan
  sesuai hasil sebenarnya.

[PR #222](https://github.com/cicconsulting-tech/MIS-CIC/pull/222) menjadi contoh pembanding untuk
matriks viewport, alur yang diuji di Chrome dengan data fiktif, dan pemeriksaan layar internal pemakai
komponen bersama.
