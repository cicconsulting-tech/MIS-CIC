# Sprint LP-01 — peningkatan landing page

**Status:** disetujui pemilik proyek 29 Desember 2026. Bagian Claude dan Codex sudah disatukan di `feature/landing-lp-01`; menunggu regresi penuh Codex, belum ada Pull Request · **Risiko:** rendah (tampilan publik, tanpa API, data, atau izin)

Landing page yang ada ditingkatkan bertahap mengikuti gambar acuan pemilik proyek (privat, di luar repository). Tanpa perubahan backend, database, dependency, token desain, atau WAF. Endpoint `GET /public/landing` ditunda.

## Aturan isi

- Halaman biasa memakai `content.ts`; mode demo (`vite --mode demo`) memakai `fixtures/preview.ts`. Keduanya berbentuk `LandingContent`, dan bagian tanpa data tidak digambar.
- Angka Hero dan Dampak berasal dari satu tempat, `statistics.ts`. `null` berarti belum disetujui dan tidak tampil.
- Peta, ranking, dan daftar konsultan dihitung dari `consultants.people`. Di demo jumlahnya sama dengan angka Hero dan Dampak (40 konsultan, 13 provinsi), dijaga `preview.test.tsx`. Di data sungguhan direktori hanya memuat konsultan yang setuju tampil, jadi bisa lebih kecil daripada angka ringkas; ranking menyebut "dihitung dari profil di direktori ini".
- Kontak bagian Kontak dan footer berasal dari satu data, `LandingContact`. Yang sudah dikonfirmasi ada di `contact.ts`: email, website, dan alamat kantor (29 Desember 2026). Nomor WhatsApp dan akun media sosial dari gambar acuan menunggu konfirmasi, jadi hanya ada di `fixtures/preview.ts`; sesudah pasti, dipindah ke `contact.ts`. Jam layanan dan baris Konsultan dihapus.
- Angka, klaim, mitra, testimoni, dan profil konsultan (Q-04) hanya ada di mode demo. Data contoh tidak ikut build produksi.
- Pendaftaran member dan pengajuan konsultasi tetap ditulis belum dibuka.

## Pembagian file

Jalur relatif terhadap `apps/web/src/features/landing/`.

| Pemilik | File |
|---|---|
| Claude (integrator) | `LandingPage.tsx`, `content.ts`, `landing.types.ts`, `statistics.ts`, `contact.ts`, `styles.ts`, `fixtures/preview.ts`, `landing.test.tsx`, `preview.test.tsx`, semua `components/` lain, atom `Brand`, dokumen ini |
| Codex | `components/ImpactSection/`, `components/ConsultantSection/`, `components/Chip/`, `assets/` |

Siapa pun yang butuh perubahan di file pihak lain memintanya lewat pemiliknya. Codex bekerja di `feature/landing-lp-01-data`; Claude menggabungkannya ke `feature/landing-lp-01`, lalu satu Pull Request ke `development`.

## Selesai bila

- [ ] Tampilan mendekati gambar acuan di HP, tablet, dan desktop, tanpa gulir mendatar.
- [ ] Bisa dipakai dengan keyboard; teks memenuhi kontras 4,5:1.
- [ ] Build produksi tidak memuat data contoh, dan halaman biasa tidak memanggil API.
- [ ] Tampilan dashboard internal tidak berubah.
- [ ] Regresi penuh sesudah integrasi, tinjauan silang GO, dan CI hijau.
