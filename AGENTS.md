# Panduan Codex untuk MIS-CIC

Kerjakan hanya tugas yang disetujui pemilik. Baca [CLAUDE.md](CLAUDE.md),
[progres](docs/06-planning/PROGRESS.md), dan [pembagian tugas](docs/06-planning/FAST_DEVELOPMENT_PLAN.md) di awal sesi. [Panduan fitur](docs/05-development/FEATURE_RECIPE.md)
dan dokumen lain dibaca sesuai kebutuhan tugas.

## Acuan keputusan

- Ikuti spesifikasi asli dan keputusan pemilik yang sudah disetujui untuk kebutuhan bisnis.
  [INITIAL_PROMPT.md](INITIAL_PROMPT.md) mengatur batasan teknis awal yang disetujui.
  Jangan menggunakannya untuk mengubah kebutuhan bisnis secara sepihak.
- Ikuti [ADR](docs/01-architecture/adr/) berstatus `accepted` untuk arsitektur.
  Jika ada konflik yang belum terselesaikan, laporkan dan tunda bagian yang terdampak.
- Pertahankan prototipe sebagai [acuan visual](docs/07-prototype/UI_DESIGN_SYSTEM.md).
  Minta izin sebelum mendesain ulang atau menyederhanakan layar yang sudah disetujui.
- Tolak akses secara default. Usulan dalam [matriks izin](docs/03-security/AUTHORIZATION_MATRIX.md)
  belum memberi hak akses. Konsultan tidak boleh menelusuri atau mengakses basis data klien
  pusat secara bebas. Batasi akses pada sumber daya klien yang didelegasikan secara eksplisit
  dan kolom yang diizinkan. Delegasi harus bisa dicabut dan akses berhenti saat dicabut.
- Isolasi akun wajib untuk setiap pembacaan dan penulisan setelah login, termasuk endpoint baru.
  Ikuti [resep fitur bagian 2](docs/05-development/FEATURE_RECIPE.md#2-izin). Skrip yang memanggil
  API langsung juga wajib mengirim `X-Expected-Actor`, termasuk untuk GET.

## Kerja paralel

1. Periksa ruang disk, RAM, `git status` dan `git worktree list`. Gunakan worktree khusus
   Codex dan simpan berkas sementara di drive D pada mesin proyek. Hindari build berat
   bersamaan. Jangan mengubah worktree atau menghentikan proses pihak lain.
2. Ikuti [alur Git](docs/05-development/GIT_WORKFLOW.md). Jalankan `git fetch origin development`
   lalu buat satu branch `feature/*` atau `fix/*` dari `origin/development` terbaru.
3. Ikuti [pembagian fitur dan file bersama](docs/05-development/GIT_WORKFLOW.md#sebelum-sprint-dimulai)
   di dokumen sprint. Jangan menulis kode fitur sebelum pembagiannya disetujui pemilik.
   `apps/api/worker-configuration.d.ts` dihasilkan Wrangler dan diabaikan Git. Jangan edit
   manual atau masukkan ke commit.
4. Paling banyak satu tugas implementasi aktif. Dalam scope yang disetujui, Level 0–2 dikerjakan
   sampai PR ke `development` tanpa meminta izin lagi. Level 3 membutuhkan tinjauan independen
   dan persetujuan pemilik sebelum digabung.
5. Codex dan Claude saling meninjau pekerjaan Level 3. Berikan ringkasan implementasi dan hasil pengujian lewat
   PR, dan tulis verdict beserta exact SHA di PR yang ditinjau. Claude adalah integrator akhir.

## Verifikasi dan penyerahan

- Untuk perubahan UI, agen menjalankan inspeksi browser, menilai screenshot, dan memperbaiki
  temuan sebelum PR dinyatakan selesai. Ikuti [UI Engineering Standards](docs/05-development/UI_ENGINEERING_STANDARDS.md).
- Untuk dokumentasi dan aset berisiko rendah, periksa perubahan dan tautan yang relevan.
  Periksa juga metadata dan hak distribusi aset sebelum publikasi.
- Level risiko, pengujian terarah, tinjauan independen, status, Batch UAT dan bentuk laporan
  mengikuti [alur Git bagian 7 sampai 10](docs/05-development/GIT_WORKFLOW.md#7-pemeriksaan-menurut-risiko).
- Untuk fitur bisnis, tambahkan pengujian otomatis sesuai
  [strategi pengujian](docs/05-development/TESTING_STRATEGY.md).
- Periksa isi staging sebelum push. Jangan melewati hook Git, aturan branch atau CI.
- Ambil kembali `development` terbaru sebelum membuat PR ke `development`. Tunggu CI
  dan laporkan hasilnya. Jangan merge, deploy atau menjalankan migrasi jarak jauh.
- Selama `DEPLOY_STAGING` bernilai `true`, PR berisi migrasi memerlukan persetujuan
  eksplisit pemilik sebelum merge karena [CI](.github/workflows/ci.yml) dapat menjalankan
  migrasi pada D1 jarak jauh.
