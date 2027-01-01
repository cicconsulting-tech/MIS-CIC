# Sprint Matching & Scheduling

**Status:** rancangan, 1 Januari 2027. Belum ada kode, migration, atau izin baru. Implementasi dimulai sesudah pemilik proyek menyetujui dokumen ini secara tertulis.

**Tujuan:** petugas mendapat rekomendasi konsultan yang bisa dijelaskan, menawarkan satu jadwal tanpa bentrok, lalu konsultan dan klien mengonfirmasinya.

**Mencakup:** Milestone 4 di [rencana cepat](FAST_DEVELOPMENT_PLAN.md) (SC-01, SC-02, AT-01), AS-01, sebagian AS-04, FR-SCH-01, FR-CON-06, BR-06, dan BR-13. Kalender dan rekomendasi semula ditunda (Q-41) atau opsional; sprint ini memajukannya atas permintaan pemilik proyek.

**Tidak termasuk:** Zoom, Google Calendar, email, pengingat otomatis, notulensi, rapat proyek, penugasan proyek, dan peran Lead Consultant.

## 1. Gap analysis

| # | Kebutuhan | Yang sudah ada | Yang kurang |
|---|---|---|---|
| 1 | Jadwal mingguan | `consultants.is_available`, satu sakelar umum | Shift dan jadwal per hari |
| 2 | Cuti dan tanggal tertentu | – | Pengecualian per tanggal, hari tutup lembaga (Q-32) |
| 3 | Preferensi klien | Pertanyaan 33–35 berupa teks bebas | Pilihan hari dan shift yang bisa dihitung |
| 4 | Rekomendasi | `ASSIGNABLE_CONSULTANT`, `hasExpertise`, `servesProvince`; saringan di Database Konsultan | Kebutuhan yang terstruktur, skor, jadwal, beban |
| 5 | Pemilihan oleh petugas | Pemilih anggota proyek, menurut nama | Pilihan dari rekomendasi, alasan pilihan manual |
| 6 | Konfirmasi | Status pengajuan `scheduled`, belum pernah diisi | Jawaban dua pihak |
| 7 | Anti bentrok | [ADR-0011](../01-architecture/adr/ADR-0011-booking-slots-unique-key.md) disetujui, tabelnya belum ada | `booking_slots` dan pemesanan atomik |
| 8 | Penjelasan AI | – | Seluruhnya, opsional |

Tiga kenyataan yang memengaruhi rancangan:

- **Kebutuhan klien berupa teks, sedangkan expertise berupa pilihan.** Petugas yang menerjemahkannya dengan memilih expertise. Jawaban formulir tidak dibaca mesin pencocok, jadi sprint ini tidak menunggu Q-63.
- **Akun konsultan baru dan hasil impor selalu nonaktif** (Q-33), sehingga mereka belum bisa dipilih maupun mengisi jadwalnya. Tanpa pengaktifan akun, rekomendasi production akan kosong.
- **Banyak klien tidak punya akun**, karena dimasukkan Tim Pusat dan pendaftaran masih tertutup. Jawaban klien harus bisa dicatat petugas.

## 2. Keputusan rancangan

1. **Satu modul `scheduling`** memiliki semua tabel baru, sesuai [MODULE_BOUNDARIES](../01-architecture/MODULE_BOUNDARIES.md). Pencocokan adalah fungsi murni di `domain`.
2. **Jadwal mingguan berulang ditambah pengecualian**, menggantikan draf `consultant_availability` per tanggal. Konsultan mengisi sekali, bukan setiap minggu.
3. **Shift 2 jam untuk memilih, slot 30 menit untuk mengunci.** Sesi berdurasi 30–120 menit, kelipatan 30, dan muat di dalam satu shift.
4. **Tawaran langsung mengunci slot**, untuk konsultan dan klien. Tawaran yang lewat waktu kedaluwarsa saat slotnya dibutuhkan, tanpa cron.
5. **Menjadi peserta sesi tidak memberi akses data klien.** Delegasi tetap satu-satunya jalan.
6. **Tahap CRM tidak berubah otomatis.** Status pengajuan menjadi `scheduled` saat kedua pihak setuju, lewat fungsi milik modul `clients`.
7. **AI tidak pernah menentukan urutan.** Tanpa AI, semua fitur tetap lengkap.

## 3. ERD

```mermaid
erDiagram
  consultants ||--o| consultant_schedules : "versi jadwal"
  consultant_schedules ||--o{ consultant_weekly_shifts : "hari dan shift"
  consultation_shifts ||--o{ consultant_weekly_shifts : ""
  consultants ||--o{ consultant_date_exceptions : "cuti atau buka khusus"
  clients ||--o{ matching_needs : ""
  consultation_requests |o--o{ matching_needs : "paling banyak satu aktif"
  matching_needs ||--o{ matching_need_expertise : ""
  matching_needs ||--o{ matching_need_shifts : "preferensi klien"
  matching_needs ||--o{ meetings : "paling banyak satu aktif"
  meetings ||--|{ meeting_participants : "konsultan dan klien"
  meetings ||--o{ booking_slots : "kunci slot"
  meetings |o--o| meetings : "dijadwal ulang dari"
```

`scheduling_closed_dates` berdiri sendiri: tanggal tutup lembaga, diisi Tim Pusat.

## 4. Rancangan migration

Dua berkas, hanya menambah. Nomor `0016` dan `0017` semula dicadangkan untuk 3A dan 3D yang masih tertahan keputusan; keduanya memakai nomor bebas berikutnya saat dikerjakan. Alokasinya dicatat di rencana cepat bersama T1.

SQL di bawah sudah dijalankan di SQLite di atas migration `0001`–`0015`, termasuk pemesanan ganda dan tawaran kedaluwarsa. Yang belum: D1 lokal lewat Wrangler dan D1 Cloudflare.

### `0016_consultant_schedules.sql`

```sql
-- Jam shift tidak diubah sesudah dipakai: nonaktifkan, lalu buat yang baru.
CREATE TABLE consultation_shifts (
  id TEXT NOT NULL PRIMARY KEY,
  name TEXT NOT NULL CHECK (length(trim(name)) BETWEEN 2 AND 40),
  start_minute INTEGER NOT NULL CHECK (start_minute BETWEEN 0 AND 1410 AND start_minute % 30 = 0),
  end_minute INTEGER NOT NULL CHECK (end_minute BETWEEN 30 AND 1440 AND end_minute % 30 = 0),
  -- Hari berlakunya: bit 0 = Senin sampai bit 6 = Minggu.
  weekday_mask INTEGER NOT NULL DEFAULT 127 CHECK (weekday_mask BETWEEN 1 AND 127),
  is_active INTEGER NOT NULL DEFAULT 1 CHECK (is_active IN (0, 1)),
  sort_order INTEGER NOT NULL,
  CHECK (end_minute > start_minute)
);
INSERT INTO consultation_shifts (id, name, start_minute, end_minute, sort_order) VALUES
  ('shift-1', 'Shift 1', 420, 540, 1),
  ('shift-2', 'Shift 2', 540, 660, 2),
  ('shift-3', 'Shift 3', 660, 780, 3),
  ('shift-4', 'Shift 4', 780, 900, 4),
  ('shift-5', 'Shift 5', 900, 1020, 5);
CREATE TRIGGER consultation_shifts_hours_fixed
BEFORE UPDATE OF id, start_minute, end_minute ON consultation_shifts
BEGIN
  SELECT RAISE(ABORT, 'shift_hours_are_fixed');
END;

-- Tanpa baris di sini berarti konsultan belum pernah mengisi jadwalnya.
CREATE TABLE consultant_schedules (
  consultant_id TEXT NOT NULL PRIMARY KEY REFERENCES consultants (id),
  updated_by TEXT NOT NULL REFERENCES users (id),
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE consultant_weekly_shifts (
  consultant_id TEXT NOT NULL REFERENCES consultant_schedules (consultant_id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  shift_id TEXT NOT NULL REFERENCES consultation_shifts (id),
  PRIMARY KEY (consultant_id, weekday, shift_id)
) WITHOUT ROWID;

-- Tanpa kolom alasan: alasan cuti bisa bersifat pribadi dan tidak dibutuhkan.
CREATE TABLE consultant_date_exceptions (
  id TEXT NOT NULL PRIMARY KEY,
  consultant_id TEXT NOT NULL REFERENCES consultants (id),
  kind TEXT NOT NULL CHECK (kind IN ('unavailable', 'available')),
  starts_on TEXT NOT NULL CHECK (starts_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  ends_on TEXT NOT NULL CHECK (ends_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  -- NULL berarti sepanjang hari.
  shift_id TEXT REFERENCES consultation_shifts (id),
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL,
  revoked_at INTEGER,
  CHECK (ends_on >= starts_on)
);
CREATE INDEX ix_date_exceptions_consultant ON consultant_date_exceptions (consultant_id, ends_on)
  WHERE revoked_at IS NULL;

CREATE TABLE scheduling_closed_dates (
  closed_on TEXT NOT NULL PRIMARY KEY
    CHECK (closed_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  label TEXT NOT NULL CHECK (length(trim(label)) BETWEEN 2 AND 80),
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL
);

-- Paling sempit lebih dulu; Marketing menunggu Q-77.
INSERT INTO role_permissions (role_id, permission_key, scope) VALUES
  ('role-super-admin', 'scheduling.read', 'all'),
  ('role-super-admin', 'scheduling.manage', 'all'),
  ('role-operations', 'scheduling.read', 'all'),
  ('role-operations', 'scheduling.manage', 'all'),
  ('role-management', 'scheduling.read', 'all'),
  ('role-consultant', 'scheduling.respond', 'own'),
  ('role-member', 'portal.schedule', 'own');
```

### `0017_consultation_meetings.sql`

```sql
-- Kebutuhan satu sesi, dalam bentuk yang bisa dihitung.
CREATE TABLE matching_needs (
  id TEXT NOT NULL PRIMARY KEY,
  client_id TEXT NOT NULL REFERENCES clients (id),
  -- NULL bila kliennya dimasukkan Tim Pusat.
  request_id TEXT REFERENCES consultation_requests (id),
  program_id TEXT NOT NULL REFERENCES programs (id),
  mode TEXT NOT NULL CHECK (mode IN ('online', 'in_person')),
  province_code TEXT REFERENCES provinces (code),
  duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (duration_minutes IN (30, 60, 90, 120)),
  earliest_on TEXT NOT NULL CHECK (earliest_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  latest_on TEXT NOT NULL CHECK (latest_on GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  closed_at INTEGER,
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (latest_on >= earliest_on),
  CHECK (mode <> 'in_person' OR province_code IS NOT NULL)
);
CREATE UNIQUE INDEX ux_needs_request ON matching_needs (request_id)
  WHERE request_id IS NOT NULL AND closed_at IS NULL;
CREATE INDEX ix_needs_open ON matching_needs (created_at DESC, id DESC) WHERE closed_at IS NULL;
CREATE INDEX ix_needs_client ON matching_needs (client_id);
CREATE TRIGGER matching_needs_request_checked BEFORE INSERT ON matching_needs
WHEN NEW.request_id IS NOT NULL AND NOT EXISTS (
  SELECT 1 FROM consultation_requests
  WHERE id = NEW.request_id AND client_id = NEW.client_id AND program_id = NEW.program_id)
BEGIN
  SELECT RAISE(ABORT, 'need_request_mismatch');
END;

CREATE TABLE matching_need_expertise (
  need_id TEXT NOT NULL REFERENCES matching_needs (id),
  option_id TEXT NOT NULL REFERENCES master_options (id),
  PRIMARY KEY (need_id, option_id)
) WITHOUT ROWID;
CREATE TABLE matching_need_shifts (
  need_id TEXT NOT NULL REFERENCES matching_needs (id),
  weekday INTEGER NOT NULL CHECK (weekday BETWEEN 1 AND 7),
  shift_id TEXT NOT NULL REFERENCES consultation_shifts (id),
  PRIMARY KEY (need_id, weekday, shift_id)
) WITHOUT ROWID;

-- Dipakai juga untuk rapat proyek nanti; sprint ini hanya menulis 'consultation'.
CREATE TABLE meetings (
  id TEXT NOT NULL PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('consultation', 'project', 'internal')),
  client_id TEXT REFERENCES clients (id),
  need_id TEXT REFERENCES matching_needs (id),
  starts_at INTEGER NOT NULL CHECK (starts_at % 1800000 = 0),
  ends_at INTEGER NOT NULL CHECK (ends_at % 1800000 = 0),
  venue TEXT NOT NULL CHECK (venue IN ('online', 'in_person')),
  join_url TEXT CHECK (join_url IS NULL OR (join_url GLOB 'https://*' AND length(join_url) <= 500)),
  location_text TEXT CHECK (length(trim(location_text)) BETWEEN 1 AND 300),
  status TEXT NOT NULL DEFAULT 'proposed' CHECK (status IN ('proposed', 'scheduled', 'completed',
    'no_show', 'declined', 'expired', 'rescheduled', 'cancelled')),
  hold_expires_at INTEGER NOT NULL,
  selection TEXT NOT NULL CHECK (selection IN ('recommended', 'manual')),
  override_reason TEXT CHECK (length(trim(override_reason)) BETWEEN 5 AND 500),
  -- Versi algoritma, peringkat, dan nilai per kriteria saat dipilih. Tanpa nama atau teks klien.
  match_json TEXT CHECK (match_json IS NULL
    OR (length(match_json) <= 2000 AND json_valid(match_json))),
  outcome_note TEXT CHECK (length(trim(outcome_note)) BETWEEN 1 AND 500),
  rescheduled_from_id TEXT UNIQUE REFERENCES meetings (id),
  idempotency_key TEXT NOT NULL,
  created_by TEXT NOT NULL REFERENCES users (id),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  CHECK (ends_at > starts_at),
  CHECK (hold_expires_at <= starts_at),
  CHECK (kind <> 'consultation' OR (client_id IS NOT NULL AND need_id IS NOT NULL)),
  CHECK (selection <> 'manual' OR override_reason IS NOT NULL)
);
CREATE UNIQUE INDEX ux_meetings_request ON meetings (created_by, idempotency_key);
CREATE UNIQUE INDEX ux_meetings_need_active ON meetings (need_id)
  WHERE status IN ('proposed', 'scheduled');
CREATE INDEX ix_meetings_upcoming ON meetings (status, starts_at);
CREATE INDEX ix_meetings_client ON meetings (client_id, starts_at);

CREATE TABLE meeting_participants (
  id TEXT NOT NULL PRIMARY KEY,
  meeting_id TEXT NOT NULL REFERENCES meetings (id),
  party TEXT NOT NULL CHECK (party IN ('consultant', 'client')),
  -- NULL hanya untuk klien yang belum punya akun.
  user_id TEXT REFERENCES users (id),
  response TEXT NOT NULL DEFAULT 'pending' CHECK (response IN ('pending', 'accepted', 'declined')),
  responded_at INTEGER,
  -- Diri sendiri, atau petugas yang mencatat jawaban lewat WhatsApp.
  recorded_by TEXT REFERENCES users (id),
  decline_reason TEXT CHECK (length(trim(decline_reason)) BETWEEN 3 AND 300),
  CHECK (party = 'client' OR user_id IS NOT NULL),
  CHECK ((response = 'pending') = (responded_at IS NULL)),
  CHECK ((response = 'pending') = (recorded_by IS NULL))
);
CREATE UNIQUE INDEX ux_participant_user ON meeting_participants (meeting_id, user_id)
  WHERE user_id IS NOT NULL;
CREATE UNIQUE INDEX ux_participant_client ON meeting_participants (meeting_id)
  WHERE party = 'client';
CREATE INDEX ix_participants_user ON meeting_participants (user_id, meeting_id);

-- Kunci utama inilah yang mencegah bentrok (ADR-0011).
CREATE TABLE booking_slots (
  -- 'user:<id>' untuk konsultan, 'client:<id>' untuk klien.
  resource_key TEXT NOT NULL CHECK (resource_key GLOB 'user:?*' OR resource_key GLOB 'client:?*'),
  slot_start_at INTEGER NOT NULL CHECK (slot_start_at % 1800000 = 0),
  meeting_id TEXT NOT NULL REFERENCES meetings (id),
  PRIMARY KEY (resource_key, slot_start_at)
) WITHOUT ROWID;
CREATE INDEX ix_slots_meeting ON booking_slots (meeting_id);

CREATE TRIGGER booking_slots_checked BEFORE INSERT ON booking_slots
WHEN NOT EXISTS (SELECT 1 FROM meetings WHERE id = NEW.meeting_id
  AND status IN ('proposed', 'scheduled')
  AND NEW.slot_start_at >= starts_at AND NEW.slot_start_at < ends_at)
BEGIN
  SELECT RAISE(ABORT, 'slot_outside_meeting');
END;
CREATE TRIGGER meetings_start_proposed BEFORE INSERT ON meetings WHEN NEW.status <> 'proposed'
BEGIN
  SELECT RAISE(ABORT, 'meeting_must_start_proposed');
END;
-- Jadwal ulang berarti rapat baru, supaya slot dan jawabannya tidak pernah berbeda dari jamnya.
CREATE TRIGGER meetings_plan_fixed BEFORE UPDATE OF id, kind, client_id, need_id, starts_at, ends_at,
  selection, override_reason, match_json, rescheduled_from_id, idempotency_key, created_by,
  created_at ON meetings
BEGIN
  SELECT RAISE(ABORT, 'meeting_plan_is_fixed');
END;
CREATE TRIGGER meetings_ended_fixed BEFORE UPDATE ON meetings
WHEN OLD.status NOT IN ('proposed', 'scheduled')
BEGIN
  SELECT RAISE(ABORT, 'meeting_is_ended');
END;
CREATE TRIGGER meetings_confirmed_by_all BEFORE UPDATE OF status ON meetings
WHEN NEW.status = 'scheduled' AND (
  EXISTS (SELECT 1 FROM meeting_participants
    WHERE meeting_id = NEW.id AND response <> 'accepted')
  OR (SELECT COUNT(DISTINCT party) FROM meeting_participants WHERE meeting_id = NEW.id) < 2)
BEGIN
  SELECT RAISE(ABORT, 'meeting_needs_all_answers');
END;
CREATE TRIGGER meetings_release_slots AFTER UPDATE OF status ON meetings
WHEN NEW.status IN ('declined', 'expired', 'rescheduled', 'cancelled')
BEGIN
  DELETE FROM booking_slots WHERE meeting_id = NEW.id;
END;
CREATE TRIGGER meetings_kept BEFORE DELETE ON meetings
BEGIN
  SELECT RAISE(ABORT, 'meeting_is_kept');
END;
```

**Pemulihan:** Worker lama mengabaikan tabel dan izin baru, jadi rollback cukup pada Worker. Ini tetap diuji seperti `0015`.

## 5. Aturan ketersediaan dan pemesanan

**Menghitung satu shift pada satu tanggal WIB**, berhenti di aturan pertama yang cocok:

1. Shift tidak aktif atau tidak berlaku di hari itu → tertutup.
2. Tanggal tutup lembaga → tertutup.
3. Ada pengecualian `unavailable` → tertutup. Cuti selalu mengalahkan buka khusus.
4. Ada pengecualian `available`, atau ada di jadwal mingguan → terbuka.
5. Selain itu → di luar jadwal.

Shift yang terbuka dikurangi slot yang terpakai. Shift itu cocok bila masih ada sisa berurutan sepanjang durasi. Slot milik tawaran kedaluwarsa dianggap kosong.

**Memesan**, dalam satu `UnitOfWork` (`db.batch()`), bukan cek lalu tulis:

1. Ubah menjadi `expired` setiap tawaran lewat waktu yang menghalangi slot atau kebutuhan ini. Trigger melepas slotnya.
2. Simpan rapat dan peserta.
3. Simpan slot konsultan dan klien dengan CTE di [DATABASE_DESIGN bagian 5](../02-database/DATABASE_DESIGN.md).
4. Penjaga: konsultan masih `ASSIGNABLE_CONSULTANT`, tidak cuti, tanggal tidak tutup, klien tidak diarsipkan, versi kebutuhan belum berubah.
5. Audit.

Slot kedua menabrak kunci utama dan membatalkan seluruh batch, dijawab 409 `SLOT_ALREADY_BOOKED`. Menyimpan cuti memakai penjaga kebalikannya: ditolak 409 bila ada sesi aktif di rentang itu. D1 menjalankan batch satu per satu, jadi keduanya tidak bisa sama-sama lolos.

**Status rapat**

| Dari | Ke | Oleh |
|---|---|---|
| `proposed` | `scheduled` | Otomatis saat semua setuju dan tawaran belum kedaluwarsa |
| `proposed`, `scheduled` | `declined` | Konsultan atau klien, sebelum sesi mulai |
| `proposed` | `expired` | Otomatis saat slotnya dibutuhkan; layar langsung menampilkannya kedaluwarsa |
| `proposed`, `scheduled` | `rescheduled`, `cancelled` | Petugas |
| `scheduled` | `completed`, `no_show` | Petugas, sesudah sesi mulai |

## 6. Algoritma matching `v1`

**Syarat wajib**, tidak bisa dilewati petugas: `ASSIGNABLE_CONSULTANT` (akun aktif, peran Konsultan, profil tidak diarsipkan, bersedia), tidak cuti, tanggal tidak tutup, dan slot kosong.

**Syarat bawaan**, bisa dilewati dengan pilihan manual beralasan: punya minimal satu expertise yang diminta; untuk tatap muka, melayani provinsinya; waktunya ada di jadwal mingguan.

| Kriteria | Nilai maksimal | Perhitungan |
|---|---|---|
| Expertise | 40 | `40 × cocok ÷ diminta` |
| Jadwal | 20 | 20 bila ada waktu di shift pilihan klien; 10 bila hanya di shift lain |
| Bidang usaha | 15 | 15 bila bidang usaha klien ada di keahlian konsultan |
| Wilayah | 15 | 15 domisili sekota; 10 melayani provinsinya; 0 selain itu |
| Beban | 10 | `max(0, 10 − 2 × sesi aktif 30 hari ke depan)` |

- Kriteria yang datanya kosong, misalnya klien tanpa kota, dikeluarkan dari pembagi: `skor = round(100 × jumlah ÷ maksimal yang berlaku)`. Klien tidak dirugikan karena datanya belum lengkap.
- **Seri** diputuskan berurutan: beban lebih kecil, sesi terakhir paling lama berlalu, lalu kode konsultan. Masukan yang sama selalu menghasilkan urutan yang sama.
- Jenis kelamin, angkatan, dan catatan internal tidak dipakai.
- Konsultan yang belum mengisi jadwal tampil di kelompok terpisah, "Jadwal belum diisi", tanpa skor. Ia hanya bisa dipilih manual.
- Setiap nilai punya kalimat tetap, misalnya "2 dari 3 spesialisasi cocok". **Inilah penjelasan utama**, bukan AI.

**Contoh.** Diminta Keuangan Syariah dan SDM, kuliner, Bandung, online, Selasa shift 2:

| Konsultan | Expertise | Jadwal | Bidang | Wilayah | Beban | Skor |
|---|---|---|---|---|---|---|
| A: keduanya, kuliner, Jakarta, Selasa shift 2, 1 sesi | 40 | 20 | 15 | 0 | 8 | **83** |
| B: SDM, kuliner, Bandung, Selasa shift 2, 0 sesi | 20 | 20 | 15 | 15 | 10 | **80** |
| C: keduanya, Bandung, hanya Kamis, 3 sesi | 40 | 10 | 0 | 15 | 4 | **69** |

**Batas Free Plan.** SQL menyaring syarat wajib dan expertise, lalu mengambil paling banyak 100 calon menurut nilai yang tidak bergantung jadwal. Jadwal, pengecualian, dan slot mereka dibaca dalam satu batch untuk rentang paling lama 14 hari. Bila calon lebih dari 100, jawaban memuat `isTruncated` dan layar meminta kriteria dipersempit. T5 mengukur CPU dengan 300 konsultan; bila mendekati 10 ms, batas calon diturunkan.

## 7. API contracts

Semua route memakai `requires(...)`, `sameActor`, dan `no-store`. Skema Zod ditulis di `packages/contracts/src/scheduling.ts` dengan `strictObject`. Di luar cakupan dijawab 404.

| Endpoint | Izin | Isi |
|---|---|---|
| `GET /me/availability` | `scheduling.respond` own | `{ version, weekly[], exceptions[], shifts[] }` |
| `PUT /me/availability/weekly` | sama | `{ version, cells: [{ weekday, shiftId }] }`, mengganti seluruhnya; 409 `STALE_VERSION` |
| `POST /me/availability/exceptions` | sama | `{ kind, startsOn, endsOn, shiftId? }`; 409 `HAS_BOOKED_SESSION` |
| `DELETE /me/availability/exceptions/{id}` | sama | Mencabut |
| `GET /me/consultations` | sama | Sesi miliknya, `cursor` dan `limit` |
| `POST /me/consultations/{id}/response` | sama | `{ version, response, declineReason? }` |
| `GET /scheduling/needs`, `GET /scheduling/needs/{id}` | `scheduling.read` all | Kebutuhan terbuka, nama usaha, status sesi |
| `POST /scheduling/needs`, `PATCH /scheduling/needs/{id}` | `scheduling.manage` all | `{ clientId, requestId?, programKey, mode, provinceCode?, durationMinutes, earliestOn, latestOn, expertiseIds[], preferredCells[] }` |
| `GET /scheduling/needs/{id}/recommendations` | `scheduling.manage` all | Di bawah |
| `POST /scheduling/needs/{id}/explanation` | sama | `{ consultantIds[] }`, paling banyak 5; `{ source: "ai" \| "template", items[] }` |
| `POST /scheduling/consultations` | sama | Di bawah; 201, atau 200 untuk kiriman ulang |
| `GET /scheduling/consultations` | `scheduling.read` all | Daftar menurut tanggal dan status |
| `POST /scheduling/consultations/{id}/response` | `scheduling.manage` all | Mencatat jawaban lewat WhatsApp: `{ version, party, response, declineReason? }` |
| `POST /scheduling/consultations/{id}/reschedule` | sama | Isi sama dengan membuat; sesi lama dan baru dalam satu batch |
| `POST /scheduling/consultations/{id}/cancel`, `/outcome` | sama | `{ version, note? }` |
| `GET, POST /scheduling/closed-dates`, `DELETE /scheduling/closed-dates/{date}` | read, manage | Tanggal tutup |
| `GET, PUT /portal/requests/{id}/schedule-preference` | `portal.schedule` own | `{ version?, mode, earliestOn, latestOn, cells[] }` |
| `GET /portal/consultations`, `POST /portal/consultations/{id}/response` | sama | Sesi miliknya dan jawabannya |

```jsonc
// GET /scheduling/needs/{id}/recommendations
{
  "data": {
    "algorithm": "v1",
    "needVersion": 3,
    "isTruncated": false,
    "candidates": [{
      "consultantId": "…", "name": "…", "rank": 1, "score": 83,
      "criteria": [{ "key": "expertise", "points": 40, "max": 40, "text": "2 dari 2 spesialisasi cocok" }],
      "openings": [{ "startsAt": "2027-01-12T02:00:00.000Z", "shiftId": "shift-2", "isPreferred": true }]
    }],
    "withoutSchedule": [{ "consultantId": "…", "name": "…" }]
  }
}
// POST /scheduling/consultations
{
  "requestId": "uuid, dibuat saat layar dibuka",
  "needId": "…", "needVersion": 3, "consultantId": "…",
  "startsAt": "2027-01-12T02:00:00.000Z",
  "venue": "online", "joinUrl": "https://…",
  "overrideReason": "wajib bila pilihannya melewati syarat bawaan"
}
```

- `openings` paling banyak 5 per calon. Server menghitung ulang peringkat, `selection`, dan `match_json`; nilai dari browser tidak dipercaya.
- **Yang dilihat konsultan:** waktu, layanan, tempat, tautan rapat, dan status. Nama serta bidang usaha klien menunggu Q-57.
- **Yang dilihat klien:** waktu, tempat, tautan rapat, nama dan expertise konsultan. Tanpa skor, kontak pribadi, atau alasan petugas.
- `joinUrl` hanya dikirim ke petugas dan peserta sesi itu, sesudah sesi `scheduled`.
- Kode baru: `SLOT_ALREADY_BOOKED`, `HAS_BOOKED_SESSION`, `PROPOSAL_EXPIRED` (409); `CONSULTANT_UNAVAILABLE`, `OVERRIDE_REASON_REQUIRED` (422).
- Audit: jadwal diubah, cuti dibuat atau dicabut, kebutuhan disimpan, sesi ditawarkan, dijawab, dijadwal ulang, dibatalkan, selesai. Isinya ID, waktu, dan status; **tanpa** alasan, tautan, atau nama.

## 8. Alur UI

```mermaid
flowchart LR
  A[Konsultan mengisi<br/>jadwal mingguan dan cuti] --> D
  B[Member memilih<br/>hari dan shift] --> C[Petugas melengkapi<br/>kebutuhan dan expertise]
  C --> D[Rekomendasi]
  D --> E{Petugas memilih}
  E -->|dari daftar| F[Tawaran, slot terkunci]
  E -->|manual, dengan alasan| F
  F --> G{Jawaban konsultan<br/>dan klien}
  G -->|semua setuju| H[Terjadwal]
  G -->|menolak atau kedaluwarsa| D
```

| Layar | Pengguna | Isi utama |
|---|---|---|
| **Jadwal Saya** `/app/jadwal-saya` | Konsultan | Kisi 7 hari × 5 shift, "Salin ke hari lain", daftar cuti, sesi yang menunggu jawaban. Di HP: satu hari per baris |
| **Penjadwalan** `/app/penjadwalan` | Petugas; Manajemen hanya melihat | Tab *Perlu dijadwalkan*, *Menunggu jawaban*, *Terjadwal* |
| **Rincian kebutuhan** | Petugas | Kebutuhan di kiri, calon di kanan: skor, kriteria ✓/–, waktu kosong. Tombol **Tawarkan**, **Pilih konsultan lain**, dan **Jelaskan** |
| **Konfirmasi tawaran** | Petugas | Ringkasan waktu WIB, tautan rapat, batas jawaban, lalu tombol WhatsApp ke kedua pihak |
| **Portal → Pengajuan** | Member | Pilih cara dan waktu yang cocok; kartu sesi dengan **Setuju** dan **Minta waktu lain** |

- Semua jam ditulis dengan "WIB". Status selalu teks, bukan warna saja.
- Keadaan kosong memberi tindakan, misalnya "Belum ada konsultan yang cocok. Longgarkan spesialisasi atau perpanjang rentang tanggal."
- Bila slot direbut petugas lain, kebutuhannya tetap terbuka dan daftar dimuat ulang dengan penjelasan.
- Memakai komponen bersama yang ada. Komponen baru satu: **ShiftGrid**, dipakai konsultan, petugas, dan member.

**Perjalanan pengguna**

1. *Konsultan* membuka Jadwal Saya, mencentang Selasa shift 2 dan Kamis shift 4, lalu menambah cuti 20–22 Januari.
2. *Member* memilih "Online, Selasa pagi" di pengajuannya. Untuk klien tanpa akun, petugas yang mengisinya dari percakapan WhatsApp.
3. *Petugas* menambahkan expertise, melihat tiga calon beserta sebabnya, lalu menawarkan calon pertama pada Selasa 09.00.
4. *Konsultan* setuju. *Member* setuju di portal, atau petugas mencatat jawabannya. Sesi menjadi Terjadwal dan tautan rapat terlihat.
5. Bila konsultan menolak, slot langsung lepas dan petugas memilih calon berikutnya.

## 9. Penjelasan AI dengan Groq (opsional)

**Bawaan: mati.** Tombol **Jelaskan** tetap berfungsi dengan kalimat tetap. AI hanya merangkai ulang nilai yang sudah dihitung, dan hanya saat tombolnya ditekan.

**Yang dikirim, daftar tertutup:**

```json
{
  "candidates": [
    { "ref": "K1", "rank": 1, "score": 83,
      "criteria": { "expertise": "2/2", "schedule": "preferred", "sector": "match", "region": "none", "workload": 1 } }
  ]
}
```

**Tidak pernah dikirim:** nama, kode, ID, kontak, nama usaha, kota, tanggal, nama pilihan expertise (diketik admin), alasan petugas, jawaban formulir, keuangan, dan akad. `K1` hanya dipetakan kembali di Worker.

| Hal | Rancangan |
|---|---|
| Letak | Port di `scheduling/application`, klien di `platform/ai/` |
| Pemanggilan | `fetch` langsung dengan batas 3 detik, tanpa percobaan ulang. Ini pengecualian dari aturan outbox karena hanya membaca; perlu ADR-0014 sebelum T9 |
| Keluaran | JSON berskema, paling panjang 300 huruf per calon. `ref` asing, tautan, atau format lain → kalimat tetap |
| Gagal, lambat, atau 429 | Kalimat tetap, `source: "template"`, tanpa pesan galat |
| Tampilan | Diberi tanda "Dibantu AI"; urutan dan nilai tidak berubah |
| Pengaturan | Var `AI_EXPLANATIONS` dan secret `GROQ_API_KEY`. Keduanya menyentuh konfigurasi pemasangan, jadi sesudah #209 |

Menurut Groq, [isi permintaan tidak disimpan secara bawaan](https://console.groq.com/docs/your-data), kecuali sementara untuk menangani gangguan atau dugaan penyalahgunaan; *Zero Data Retention* menutup pengecualian itu dan **wajib dinyalakan**. Model dipilih saat T9 dari [yang mendukung keluaran berskema](https://console.groq.com/docs/structured-outputs). Batas paket gratis dibaca di halaman Limits akunnya, karena [dokumentasi publiknya](https://console.groq.com/docs/rate-limits) tidak merincinya.

## 10. Task breakdown

Level menurut [GIT_WORKFLOW bagian 7](../05-development/GIT_WORKFLOW.md#7-pemeriksaan-menurut-risiko). Level 3 butuh tinjauan independen GO.

| Tugas | Isi | Level | Bergantung pada |
|---|---|---|---|
| **T1** Fondasi jadwal | `0016`, izin baru, kontrak, domain ketersediaan | 3 | Persetujuan dokumen ini |
| **T2** Jadwal Saya | API dan layar konsultan, `ShiftGrid`, tanggal tutup | 2 | T1 |
| **T3** Mesin pemesanan | `0017`, tawaran, pelepasan slot, kedaluwarsa | 3 | T1 |
| **T4** Kebutuhan dan preferensi | API kebutuhan, preferensi di portal | 3 | T3 |
| **T5** Matching `v1` | Skor di domain, pembacaan calon, ukuran CPU | 2 | Domain: tidak ada. Endpoint: T4 |
| **T6** Layar Penjadwalan | Rekomendasi, tawaran, pilihan manual | 2 | T3, T4, T5 |
| **T7** Konfirmasi | Jawaban konsultan, member, dan catatan petugas; status pengajuan | 3 | T3; Q-65, Q-57 |
| **T8** Sesudah terjadwal | Jadwal ulang, batal, hasil, penanda di Beranda | 2 | T7 |
| **T9** Penjelasan AI | Bagian 9 dan ADR-0014 | 3 | T6, #209 selesai, Q-80 |
| **T10** Penutupan | Regresi CI, satu pemasangan development berizin, Batch UAT | – | T1–T8 |

```mermaid
flowchart LR
  T1 --> T2
  T1 --> T3 --> T4 --> T6
  T5a[T5 domain] --> T5b[T5 endpoint] --> T6
  T4 --> T5b
  T3 --> T7 --> T8 --> T10
  T2 --> T10
  T6 --> T10
  T6 -.-> T9
```

**Mulai besok:** T1 dan bagian domain T5 secara paralel. T5 domain berupa fungsi murni, tanpa database atau izin. Layar portal di T4 dan T7 berada di area Codex menurut pembagian file yang berlaku.

**Risiko utama**

| Risiko | Penanganan |
|---|---|
| Rekomendasi kosong karena akun nonaktif atau jadwal belum diisi | Q-78; kelompok "Jadwal belum diisi" |
| CPU di atas 10 ms | Batas 100 calon dan 14 hari; diukur di T5 sebelum T6 |
| Tawaran tidak dilihat karena belum ada notifikasi | Tombol WhatsApp, penanda di Beranda, batas waktu jawaban |
| Data klien bocor ke konsultan | Peserta tidak memberi akses; test negatif di T7 |

## 11. Acceptance criteria

**Ketersediaan**
- [ ] Konsultan hanya membaca dan mengubah jadwalnya sendiri; Member dan peran lain ditolak.
- [ ] Cuti mengalahkan buka khusus dan jadwal mingguan; tanggal tutup mengalahkan semuanya.
- [ ] Cuti di atas sesi aktif ditolak 409 dan menyebut waktunya.
- [ ] Batas hari dihitung WIB, termasuk pergantian bulan dan tahun.

**Pemesanan**
- [ ] 20 tawaran bersamaan untuk slot yang sama menghasilkan tepat satu sesi; 19 dijawab 409 tanpa sisa data.
- [ ] Satu klien tidak bisa punya dua sesi yang bertumpuk, walau konsultannya berbeda.
- [ ] Cuti dan tawaran yang bersamaan tidak bisa sama-sama tersimpan.
- [ ] Menolak, membatalkan, dan menjadwal ulang melepas slot di batch yang sama.
- [ ] Tawaran kedaluwarsa tidak bisa disetujui dan tidak menghalangi tawaran baru.
- [ ] Kiriman ulang dengan `requestId` yang sama tidak membuat sesi kedua.

**Matching**
- [ ] Masukan yang sama selalu menghasilkan urutan yang sama; contoh di bagian 6 menjadi test.
- [ ] Konsultan nonaktif, diarsipkan, tidak bersedia, cuti, atau bentrok tidak pernah muncul dan tidak bisa dipaksa.
- [ ] Setiap nilai punya penjelasan tetap tanpa AI.
- [ ] Melewati syarat bawaan wajib beralasan, tercatat, dan ditandai di sesi.
- [ ] 300 konsultan contoh selesai di bawah batas CPU, paling banyak 3 batch D1.

**Konfirmasi dan akses**
- [ ] `scheduled` hanya tercapai bila konsultan dan klien setuju; dijaga server dan database.
- [ ] Jawaban yang dicatat petugas menyimpan siapa pencatatnya.
- [ ] Konsultan tetap tidak bisa membuka data klien sesudah menjadi peserta. Sesi orang lain dijawab 404.
- [ ] Setiap endpoint punya test berhasil, input salah, tanpa login, peran salah, dan milik orang lain.

**AI**
- [ ] Dengan AI mati, gagal, lambat, atau 429, layar tetap lengkap.
- [ ] Test menolak isian apa pun di luar daftar tertutup, dengan data penanda di nama, kontak, jawaban, keuangan, dan akad.
- [ ] Urutan dan nilai sama persis dengan atau tanpa AI.

## 12. Keputusan stakeholder

Hanya yang mengubah perilaku. Selama belum dijawab, sikap sementara yang dipakai adalah yang paling sempit, dan mengubahnya nanti tidak membongkar pekerjaan.

| # | Pertanyaan | Usulan | Sikap sementara | Menahan |
|---|---|---|---|---|
| Q-77 | Siapa yang boleh memilih konsultan dan menawarkan jadwal? | Super Admin, Operasional, dan Marketing (sesuai spesifikasi 4.6) | Tanpa Marketing | – |
| Q-65 | Boleh petugas mencatat jawaban WhatsApp atas nama klien atau konsultan? | Boleh, dengan nama pencatat | Hanya untuk klien tanpa akun | T7 |
| Q-57 | Apa yang dilihat konsultan tentang klien di sesinya? | Nama usaha dan bidang usaha | Tidak keduanya | T7 |
| Q-78 | Konsultan yang akunnya nonaktif: diaktifkan dulu, atau petugas boleh mengisi jadwalnya? | Aktifkan akunnya; petugas tidak mengisi | Sama dengan usulan | Pemakaian nyata |
| Q-79 | Berapa lama tawaran berlaku, hari apa saja layanan buka, dan apakah Jumat shift 3 ditutup? | 48 jam; Senin–Sabtu; Jumat shift 3 ditutup | 48 jam; semua hari terbuka, karena konsultan memilih sendiri | – |
| Q-80 | Apakah Groq dipakai, siapa pemilik akunnya, dan apakah ada anggaran bila batas gratis habis? | Ditunda sampai T8 selesai | Mati | T9 |

**Tidak perlu diputuskan sekarang:** akun rapat (Q-09), karena tautan ditempel petugas; Lead Consultant (Q-60), karena nanti cukup menambah baris izin; akses jawaban pengajuan (Q-63), karena tidak dibaca.

**Bobot skor** di bagian 6 ikut disetujui bersama dokumen ini. Mengubahnya nanti berarti menaikkan versi algoritma, tanpa migration.
