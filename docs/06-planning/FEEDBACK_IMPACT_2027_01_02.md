# Dampak Feedback Stakeholder, 2 Januari 2027

**Status:** arah Sprint A dan rencana Sprint C disetujui pemilik proyek, 2 Januari 2027. Pelaksanaan Sprint A ada di [SPRINT_A_BUSINESS_FOUNDATION](SPRINT_A_BUSINESS_FOUNDATION.md). Sprint C belum dimulai. Jawaban sementara di bagian 7 bersifat **provisional**, bukan keputusan stakeholder.

**Dasar:** ringkasan feedback dari pemilik proyek (enam butir dan judul sembilan sprint), skema sampai `0017`, kode `0c49fcf`, [audit 29 Desember](../00-discovery/REQUIREMENT_AUDIT_2026_12_29.md), dan [celah alur klien](../00-discovery/CLIENT_JOURNEY_GAP.md). **Naskah feedback lengkapnya belum diterima.** Sprint B dan E sampai I hanya dipetakan dari judulnya ke kebutuhan yang sudah tercatat; isinya harus dicocokkan lagi.

## 1. Kesimpulan

1. **Satukan di layar dan alur, bukan dengan menggabungkan tabel.** "Member" menjadi satu-satunya nama dan daftar. Tabel `clients` tetap ada sebagai data usahanya, karena kode klien, riwayat tahap, proyek, delegasi, dan pengajuan semuanya menunjuk ke sana.
2. **Pipeline per layanan membutuhkan tabel baru, "kasus layanan".** Sekarang satu klien hanya punya satu tahap. Satu tabel yang sama menjawab butir 2 dan 4.
3. **Semua langkahnya hanya menambah.** Tidak ada tabel yang dihapus atau dibangun ulang.
4. **T1, T2, dan T5a tetap terpakai tanpa perubahan. T3 ditahan**, karena migration-nya mengikat jadwal ke model klien yang lama.
5. **Master layanan dan mesin pipeline bisa dikerjakan sekarang**, tanpa menunggu keputusan stakeholder.

## 2. Enam butir feedback

| # | Feedback | Sudah ada | Yang menghalangi sekarang | Perubahan |
|---|---|---|---|---|
| 1 | Klien disatukan ke Member | `clients.member_id`, unik: satu member paling banyak satu klien | Dua menu, dua daftar, dua kelompok izin. Klien yang dimasukkan Tim Pusat tidak punya akun, sedangkan member wajib punya akun dan email | Satu daftar Member berisi dua keadaan: **punya akun** dan **belum punya akun** |
| 2 | Member baru masuk follow-up | Follow up, tetapi menempel pada klien | Klien baru dibuat saat pengajuan **pertama**. Pendaftaran hanya menyimpan nama; klien wajib punya nama usaha dan WA | Member baru langsung mendapat kasus di pipeline Follow-up, tanpa harus menjadi klien dulu |
| 3 | Master layanan | `programs`: 3 layanan untuk pengajuan | Landing memuat 8 layanan yang ditulis di kode dan tidak cocok dengan 3 itu. Kunci layanan juga dikunci di kontrak | `programs` menjadi satu sumber, diatur Super Admin; landing dan formulir membacanya |
| 4 | Pipeline per layanan | 11 tahap tetap, satu per klien | Aturan database dan 12 berkas kode menyebut tahap tertentu, misalnya Akad dan Tidak lanjut | Pipeline, tahap, kasus, dan riwayatnya sebagai data |
| 5 | Pilih Member dan tim saat membuat proyek | **Tim sudah bisa:** ketua dan sampai 20 anggota dalam satu formulir | Yang dipilih masih Klien. Proyek pendampingan masih ditolak server (Q-55) | Pemilih Member; proyek ditautkan ke kasus layanannya |
| 6 | Matching & Scheduling | T1, T2, T5a, rancangan T3 sampai T8 | `matching_needs` dan `meetings` menunjuk `clients` dan satu layanan | Bagian 6 |

## 3. Model data yang diusulkan

```mermaid
erDiagram
  members |o--o| clients : "akun dan data usahanya"
  programs ||--o{ pipelines : "punya pipeline"
  pipelines ||--|{ pipeline_stages : "urutan tahap"
  pipelines ||--o{ service_cases : ""
  members |o--o{ service_cases : "punya akun"
  clients |o--o{ service_cases : "data usaha"
  service_cases ||--|{ service_case_history : "riwayat tahap"
  service_cases |o--o{ consultation_requests : "asal pengajuan"
  service_cases |o--o{ projects : "dikerjakan di"
```

| Hal | Ketentuan |
|---|---|
| Pemilik kasus | `member_id` atau `client_id`, sedikitnya satu. Member yang baru mendaftar cukup `member_id` |
| Pipeline Follow-up | Satu pipeline tanpa layanan, tempat semua member baru masuk |
| Pipeline layanan | Satu per layanan, dengan nama dan urutan tahapnya sendiri |
| Arti tahap | Setiap tahap punya jenis tetap: terbuka, akad, berjalan, selesai, atau gagal. Aturan seperti "akad sebelum pendampingan" memakai jenisnya, bukan nama tahap |
| Riwayat | Hanya ditambah, seperti `client_stage_history` |
| Pindah bersamaan | `version`, lalu 409 `STALE_VERSION` |

**Ditolak: memindahkan klien ke tabel `members`.** Klien tanpa akun tidak punya email untuk dijadikan pengguna, dan membangun ulang `clients` menyentuh semua trigger, delegasi, serta riwayatnya.

### Urutan migration yang aman

| Langkah | Isi | Bila harus mundur |
|---|---|---|
| 1. Tambah | Tabel baru dan kolom boleh kosong | Worker lama tetap jalan; tabelnya diabaikan |
| 2. Isi | Satu kasus untuk setiap klien, di pipeline "Umum" yang meniru 11 tahap sekarang, dan satu kasus Follow-up untuk member tanpa klien | Hapus kasusnya; data asal tidak berubah |
| 3. Pindah baca | Papan CRM dan daftar Member membaca kasus. Tahap klien yang lama tetap ditulis | Kembalikan versi Worker |
| 4. Hentikan tulis lama | Hanya sesudah terbukti di production, dengan izin tertulis tersendiri | – |

- Selama langkah 3, tahap klien lama tetap menjadi sumber untuk delegasi, langkah portal, dan syarat proyek. Kasus di pipeline "Umum" dan tahap klien ditulis dalam satu batch, supaya tidak pernah berbeda.
- Jumlah klien, member, riwayat, proyek, dan delegasi dibandingkan sebelum dan sesudah setiap migration.
- **Tidak ada penggabungan otomatis.** Klien dan member yang tampak sama (nomor WA) hanya ditandai; petugas yang menautkan (Q-73).
- Production masih di `0015`. Migration baru tidak ikut kandidat cutover `baf49f9`.

### Risiko izin saat daftar disatukan

Menggabungkan dua daftar bisa membuka data tanpa ada yang mengubah izin:

| Peran | Klien | Member |
|---|---|---|
| Super Admin, Manajemen, Operasional | Melihat, termasuk kontak pemilik | Melihat, termasuk kontak |
| Marketing | Melihat, **termasuk kontak pemilik** | Melihat, **tanpa kontak** |
| QA | Melihat, tanpa kontak | **Tidak bisa** |

**Aturan sementara:** setiap kolom tetap dijaga izin asalnya. Marketing tidak mendapat kontak member dan QA tidak mendapat daftar member sampai Q-83 dijawab. Jaminan yang ada tetap berlaku: konsultan tidak bisa membuka database klien, dan keuangan punya izin sendiri.

## 4. Sprint

**Ukuran** dihitung dari pengerjaan AI, termasuk test terarah. Acuannya T2: sekitar 3.100 baris, 11 endpoint, dan 3 layar selesai dalam kira-kira setengah jam. **S** sampai 20 menit, **M** kira-kira setengah jam, **L** satu sampai satu setengah jam. **Belum termasuk** CI, tinjauan Codex, penggabungan, dan jawaban stakeholder; bagian itulah yang biasanya paling lama.

### Sprint A — Business Foundation (prioritas 1)

| Tugas | Isi | Ukuran | Level | Bergantung pada | Pelaksana |
|---|---|---|---|---|---|
| **A1** Master layanan | Kolom keterangan, ikon, tampil di landing, dan versi di `programs`; layar Super Admin dengan izin `master-data.manage` yang sudah ada; kunci layanan menjadi data | M | 3 | #254 digabung | Claude 1 |
| **A2** Mesin pipeline | Tabel bagian 3, pengisian awal, aturan pindah tahap, test kenaikan migration | L | 3 | A1 | Claude 1 |
| **A3** Member baru masuk Follow-up | Kasus dibuat di batch yang sama untuk daftar sendiri, tambah manual, dan impor | S | 3 | A2 | Codex |
| **A4** Daftar Member tunggal | Gabungan klien dan member, penanda akun, saringan; alamat lama `/app/klien` tetap terbuka | L | 3 | A2; Q-83 hanya untuk Marketing dan QA | Claude 1 |
| **A5** Papan CRM per layanan | Pilih pipeline, pindah tahap, atur tahap per pipeline | M | 2 | A2; isi tahapnya Q-81 | Claude 2 sesudah cutover |
| **A6** Landing membaca master layanan | Endpoint publik dengan pembatas laju dan simpanan seperti direktori konsultan; bila gagal, tampil daftar bawaan | M | 3 | A1, Q-82 | Codex |

### Sprint C — Integrasi Member, CRM, dan Proyek (prioritas 2)

**Belum boleh dimulai** sebelum A1 dan A2 terintegrasi. Urutannya: #261 → #264 → #266 → A3, A4, A5 → Sprint C, tanpa PR bertumpuk.

**Sudah ada, tidak diulang:** ketua dan sampai 20 anggota dalam satu formulir, pencarian konsultan menurut expertise dan wilayah tugas, tombol "Buat proyek" dari klien Layak, dan skor tiga teratas (T5a). Kasus layanan dan Follow-up otomatis ada di A2.

| Tugas | Isi | Ukuran | Level | Bergantung pada |
|---|---|---|---|---|
| **C1** Follow-up semua Member | Catatan, jadwal, dan PIC pada kasus Follow-up, dengan migration. Sekarang catatan dan jadwal hanya bisa untuk klien, dan PIC kasus belum bisa diisi | M | 3 | A3 |
| **C2** Pilih Member | Pemilih Member menggantikan Klien di formulir proyek | S | 2 | A4 |
| **C3** Proyek dari kasus layanan | Tautan kasus ke proyek, boleh kosong, dengan migration; tombol "Buat proyek" di kasus | S | 3 | A2; tombolnya A5 |
| **C4** Peran khusus di proyek | Sebutan berupa teks bebas di samping ketua, konsultan, atau QA (Q-88). Satu PR dan satu migration dengan C3 | S | 3 | A2 |
| **C5** Tiga rekomendasi di formulir proyek | Memakai skor T5a, tanpa mesin kedua | M | 3 | C2, T3, T5b, **Q-89** |

Nomor migration diambil sesudah `0019`, menurut urutan penggabungan dengan T3. Di luar paket ini: proyek pendampingan (**Q-55**) serta PIC Pusat dan pengawas sebagai peran proyek (**Q-54**).

**Selesai bila:**

- **C1:** Member tanpa data usaha atau yang tidak Layak tetap bisa dicatat, dijadwalkan, dan diberi PIC. Penutupan manual wajib beralasan dan masuk audit; data Member dan riwayat kasusnya tetap ada (Q-90).
- **C2:** Member dicari dari satu daftar; yang belum punya data usaha diarahkan melengkapinya; klien tanpa akun tetap bisa dipilih; syarat Layak tetap diperiksa server.
- **C3:** kasus milik klien lain ditolak; kasus menampilkan proyeknya; proyek lama tanpa kasus tetap sah; tahap CRM tidak berubah otomatis.
- **C4:** test membuktikan sebutan tidak menambah izin atau akses data klien.
- **C5:** alasan setiap rekomendasi tampil; pilihan manual wajib beralasan; konsultan yang tidak memenuhi syarat wajib ditolak server.

### Sprint D — Matching & Scheduling lanjutan (prioritas 3)

Rinciannya di bagian 6. T3 (L), T4 (M), T5b (M), T6 (L), T7 (M), T8 (M), T11 (S).

### Sprint lain

Dipetakan dari judulnya saja. Yang ditandai ❓ tidak punya kebutuhan tertulis, jadi tidak diberi ukuran.

| Sprint | Sudah ada | Yang diketahui belum ada | Menunggu | Prioritas |
|---|---|---|---|---|
| **B** UI/UX Feedback | Komponen bersama dan standar UI | TD-33 (formulir pengajuan), ukuran S | ❓ Daftar layar dan keluhannya. Layar Klien, CRM, dan Member sebaiknya menunggu A4 dan A5 supaya tidak dikerjakan dua kali | 2, paralel untuk layar lain |
| **E** Assessment & Consultation | Proyek jenis assessment, pengajuan, daftar pengajuan | Membaca jawaban dan mengubah status (M); penugasan, kiriman hasil, review, revisi, approval (beberapa tugas L) | Q-63, Q-66, Q-67, Q-31 | 3 |
| **F** Agenda & Calendar | Arah Q-46: dikelola Super Admin dan Operasional, dilihat Tim Pusat; kalender libur T2 | Agenda umum dan tampilan kalender (M) | Nomor migration; Q-69 hanya untuk event member | 3, bisa paralel |
| **G** Leaderboard | Ranking sebaran konsultan di landing | ❓ | **Q-85**. Kinerja orang adalah data pribadi | 5 |
| **H** Portal & Administration | Portal profil, pengajuan, perangkat; pendaftaran tertutup | Sakelar pendaftaran (S); progres dan hasil di portal sesudah Sprint E | Q-36 untuk membuka pendaftaran | 4 |
| **I** External Integrations | Login Google; tombol WhatsApp manual | Drive, Calendar, rapat online, email, lewat outbox | **Q-09, Q-10, Q-86**; layanan berbayar butuh izin tertulis | 5 |

## 5. Urutan dan pekerjaan paralel

```mermaid
flowchart LR
  T1["T1 (#254)"] --> T2 --> A1
  A1 --> A2
  A1 --> A6
  A2 --> A3
  A2 --> A4 --> C2
  A3 --> C1
  A2 --> A5
  A2 --> C3["C3 dan C4"]
  C2 --> C5
  A2 --> T3b["T3 disesuaikan"] --> D["Sprint D"]
  D --> C5
  C3 --> E["Sprint E"]
  F["Sprint F"]
```

| Gelombang | Claude 1 | Codex | Claude 2 |
|---|---|---|---|
| Sekarang | T2 sampai digabung, lalu A1 | Tinjauan #254, lalu A1 | Cutover production |
| 1 | A2 | Sakelar pendaftaran (H), TD-33 (B) | Cutover, lalu F |
| 2 | A4 | A3, lalu A6 | A5 |
| 3 | C1, C2, lalu C3 bersama C4 | Layar sesuai Sprint B | T3 yang sudah disesuaikan |

- **File bersama** (`app.ts`, `composition-root.ts`, `routes.tsx`, `navigation.ts`, jenis audit) diubah di commit terakhir.
- **Nomor migration:** `0018` untuk A1 dan `0019` untuk A2. T3, yang semula memakai `0018`, mengambil nomor berikutnya. Nomor digabung berurutan.
- Penulis sebuah tugas Level 3 tidak menjadi peninjaunya.

## 6. Dampak ke Smart Matching & Scheduling

| Bagian | Dampak | Keputusan |
|---|---|---|
| T1 shift, jadwal, cuti, zona waktu | Tidak ada; semuanya milik konsultan | Lanjut |
| T2 Jadwal Saya | Tidak ada | Lanjut, tanpa grant |
| T5a skor | Tidak ada; hanya menerima fakta jadi | Tetap |
| **T3 pemesanan** | `matching_needs` dan `meetings` wajib `client_id`; `ux_needs_request` menganggap satu kebutuhan per pengajuan | **Tahan sampai A2.** Tambahkan `case_id` **sebelum** digabung, karena migration yang sudah digabung tidak boleh diubah |
| Kunci slot klien | Satu klien tidak bisa punya dua sesi bertumpuk walau layanannya berbeda | Tetap per klien, **bukan** per kasus |
| T4 kebutuhan | Layanan dipilih dari tiga pilihan tetap | Mengikuti A1; kebutuhan dibuat dari kasus |
| T5b dan T6 | Layar Penjadwalan berisiko menjadi papan kedua di samping CRM | Dibuka dari kasus layanan; alurnya tetap |
| T7 status pengajuan | Status `scheduled` bisa berbeda dari tahap kasus | Tahap tidak berubah otomatis (Q-48) sampai Q-81 menentukan lain |
| T11 izin | Tidak berubah; Q-77 tetap provisional | Tanpa grant sampai disetujui |

## 7. Keputusan stakeholder

**Benar-benar menahan:**

| ID | Pertanyaan | Yang tertahan | Yang tetap jalan |
|---|---|---|---|
| **Q-81** | Apa saja tahap setiap layanan, dan mana yang berarti akad, selesai, dan gagal? | Isi pipeline per layanan di A5 | A2, dengan pipeline Umum dan Follow-up |
| **Q-82** | Daftar resmi layanan: 3 di formulir, 8 di landing, atau gabungannya? Mana yang bisa diajukan? | A6 dan isi akhirnya | A1 |
| **Q-83** | Sesudah disatukan, apa yang dilihat Marketing dan QA? | Akses dua peran itu di A4 | A4 untuk tiga peran lain |
| **Q-85** | Leaderboard mengukur apa, dan siapa yang melihatnya? | Seluruh Sprint G | – |
| **Q-86** | Integrasi mana yang didahulukan, dan akun siapa? | Seluruh Sprint I | – |
| Q-55 | Syarat administrasi sebelum pendampingan | Proyek pendampingan | C1 sampai C4 |
| **Q-89** | Siapa yang memilih konsultan proyek, dan beban proyek dihitung dari apa? | C5 | C1 sampai C4 |
| Q-63 | Siapa yang membaca dan mengubah pengajuan | Awal Sprint E | – |
| Q-77 | Siapa yang memilih konsultan dan menawarkan jadwal | T11 | T3 sampai T8 |

**Tidak menahan; memakai usulan sementara:**

| ID | Pertanyaan | Usulan sementara |
|---|---|---|
| Q-84 | Bolehkah satu member punya beberapa kasus aktif? | Satu per layanan; beberapa layanan boleh bersamaan |
| Q-87 | Siapa PIC member baru, dan berapa lama batas follow-up pertamanya? | Masuk tanpa PIC dan tampil di antrean "Belum ada PIC" |
| Q-88 | Peran khusus proyek: teks bebas atau daftar? | Teks bebas, hanya sebutan, tanpa izin atau akses data baru |
| Q-90 | Kapan follow-up Member yang tidak Layak dianggap selesai? | Ditutup manual dengan alasan dan audit; tidak ada data atau riwayat yang dihapus |
| Q-91 | "Lulusan" berarti Asal kelas atau Angkatan? | Asal kelas, tanpa perubahan struktur data |
| Q-19 | Satu usaha dengan beberapa akun, atau sebaliknya | Tetap satu member satu usaha |

## 8. Yang tidak dikerjakan

Penghapusan atau penggabungan tabel, perubahan `client_stage_history`, pemberian izin baru, penggabungan data otomatis, serta perubahan `main`, production, dan kandidat cutover.
