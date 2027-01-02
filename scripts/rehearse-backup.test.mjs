// Data di sini seluruhnya buatan.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { after, test } from "node:test";
import {
  applyMigrations,
  loadBackup,
  MIGRATIONS,
  openDatabase,
  PRODUCTION_CONSENTS,
  rehearse,
} from "./rehearse-backup.mjs";

const temporary = mkdtempSync(path.join(tmpdir(), "cic-latihan-"));
after(() => rmSync(temporary, { recursive: true, force: true }));

const user = (id, role, status = "active") => `
  INSERT INTO users (id, realm, email, email_normalized, google_sub, full_name, status, created_at, updated_at)
    VALUES ('${id}', 'internal', '${id}@contoh.test', '${id}@contoh.test', 'g-${id}', 'Nama Rahasia ${id}', '${status}', 1, 1);
  INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('${id}', '${role}', 1);
  INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at)
    VALUES ('hash-${id}', '${id}', 1, 1, 9);`;

/** Database seperti production, pada migration ke-`amount`. */
function database(amount = 10) {
  const db = openDatabase();
  applyMigrations(db, MIGRATIONS.slice(0, amount));
  db.exec(`CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT UNIQUE,
    applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP NOT NULL);`);
  for (const { name } of MIGRATIONS.slice(0, amount))
    db.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
  db.exec(user("admin", "role-super-admin") + user("qa", "role-qa", "disabled"));
  return db;
}
/** Satu akun Member, menurut keadaan yang dihasilkan alur resmi. */
const member = (
  id,
  { status = "active", sub = `g-${id}`, reason = null, consent = "pilot-1", withdrawn = null } = {},
) => `
  INSERT INTO users (id, realm, email, email_normalized, google_sub, full_name, status, disabled_reason, created_at, updated_at)
    VALUES ('${id}', 'member', '${id}@contoh.test', '${id}@contoh.test', ${sub ? `'${sub}'` : "NULL"},
      'Nama Rahasia ${id}', '${status}', ${reason ? `'${reason}'` : "NULL"}, 1, 1);
  INSERT INTO user_roles (user_id, role_id, granted_at) VALUES ('${id}', 'role-member', 1);
  INSERT INTO members (id, user_id, created_at, updated_at) VALUES ('profil-${id}', '${id}', 1, 1);
  ${
    consent
      ? `INSERT INTO consent_records (id, user_id, purpose, policy_version, granted_at, withdrawn_at)
    VALUES ('setuju-${id}', '${id}', 'service_processing', '${consent}', 1, ${withdrawn});`
      : ""
  }`;
const PENDING = "persetujuan-member-belum-ada";
/** Semua keadaan yang sah: mendaftar, menunggu, dinonaktifkan, ditarik, dan dihapus. */
const LEGITIMATE = [
  member("daftar"),
  member("menunggu", { status: "disabled", sub: null, reason: PENDING, consent: null }),
  member("dinonaktifkan", { status: "disabled" }),
  member("ditarik", { status: "disabled", sub: null, reason: PENDING, withdrawn: 2 }),
  member("dihapus", { status: "disabled", sub: null, reason: "erased", withdrawn: 2 }),
].join("");

/** Bentuknya seperti `wrangler d1 export`: tabel dan isinya, lalu index dan trigger. */
function dump(db) {
  const objects = db
    .prepare(
      "SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' ORDER BY rowid",
    )
    .all();
  const literal = (value) =>
    value === null
      ? "NULL"
      : typeof value === "string"
        ? `'${value.replaceAll("'", "''")}'`
        : value;
  const lines = ["PRAGMA defer_foreign_keys=TRUE;"];
  for (const { type, name, sql } of objects.filter((item) => item.type === "table")) {
    lines.push(`${sql};`);
    for (const row of db.prepare(`SELECT * FROM "${name}"`).all())
      lines.push(`INSERT INTO "${name}" VALUES(${Object.values(row).map(literal).join(",")});`);
    assert.equal(type, "table");
  }
  for (const { sql } of objects.filter((item) => item.type !== "table")) lines.push(`${sql};`);
  return lines.join("\n");
}
const problemsAfter = (change, amount) => {
  const db = database(amount);
  db.exec(change);
  return rehearse(db).problems.join("\n");
};

for (const amount of [9, 10, 15])
  test(`backup pada migration ${amount} dimuat dan dinaikkan tanpa mengubah data lama`, () => {
    const result = rehearse(loadBackup(dump(database(amount))));
    assert.deepEqual(result.problems, []);
    assert.deepEqual(
      [result.applied, result.total, result.triggers, result.superAdmins],
      [amount, 16, 54, 1],
    );
    const table = (name) => result.tables.find(({ tabel }) => tabel === name);
    assert.deepEqual(table("users"), { tabel: "users", sebelum: 2, sesudah: 2, hilang: 0 });
    assert.deepEqual(table("sessions"), { tabel: "sessions", sebelum: 2, sesudah: 2, hilang: 0 });
    assert.deepEqual([table("roles").sebelum, table("roles").sesudah], [amount < 11 ? 6 : 7, 7]);
  });

test("akun Member yang sah lulus, dihitung, dan tidak berubah", () => {
  const db = database(15);
  db.exec(LEGITIMATE);
  const result = rehearse(loadBackup(dump(db)));
  assert.deepEqual(result.problems, []);
  assert.deepEqual(result.members, { active: 1, disabled: 4 });
  const members = result.tables.find(({ tabel }) => tabel === "members");
  assert.deepEqual(members, { tabel: "members", sebelum: 5, sesudah: 5, hilang: 0 });
});

test("teks persetujuan production sama dengan kontrak aplikasi", () => {
  const source = readFileSync(
    new URL("../packages/contracts/src/members.ts", import.meta.url),
    "utf8",
  );
  const list = source.slice(source.indexOf("export const memberConsentTexts"));
  const versions = [...list.slice(0, list.indexOf("\n];")).matchAll(/^ {4}version: "([^"]+)"/gm)];
  assert.deepEqual(
    versions.map(([, version]) => version),
    PRODUCTION_CONSENTS,
  );
});

/** Masing-masing ditambahkan di samping Member yang sah, dan hanya pelanggarannya yang dilaporkan. */
const violations = {
  "aktif tanpa persetujuan": [
    member("x", { consent: null }),
    "1 Member aktif tanpa persetujuan yang berlaku",
  ],
  "aktif sesudah persetujuannya ditarik": [
    member("x", { withdrawn: 2 }),
    "1 Member aktif tanpa persetujuan yang berlaku",
  ],
  "aktif tanpa tautan Google": [member("x", { sub: null }), "1 Member aktif tanpa tautan Google"],
  "persetujuan teks uji development": [
    member("x", { consent: "uji-development-1" }),
    "1 persetujuan dengan teks yang tidak berlaku di production",
  ],
  "tanpa profil": [
    `${member("x")} DELETE FROM members WHERE user_id = 'x';`,
    "1 akun Member tanpa profil atau tanpa peran Member",
  ],
  "tanpa peran": [
    `${member("x")} DELETE FROM user_roles WHERE user_id = 'x';`,
    "1 akun Member tanpa profil atau tanpa peran Member",
  ],
  "profil milik akun internal": [
    "INSERT INTO members (id, user_id, created_at, updated_at) VALUES ('p', 'qa', 1, 1);",
    "1 profil Member milik akun internal",
  ],
  "nonaktif tanpa alasan yang dikenal": [
    member("x", { status: "disabled", sub: null, consent: null }),
    "1 Member nonaktif tanpa tautan Google dan tanpa alasan yang dikenal",
  ],
  "menunggu persetujuan padahal sudah ada": [
    member("x", { status: "disabled", sub: null, reason: PENDING }),
    "1 Member menunggu persetujuan, padahal persetujuannya berlaku",
  ],
  "pendaftaran masih terbuka": [
    "UPDATE member_registration SET is_open = 1, consent_version = 'pilot-1' WHERE id = 1;",
    "pendaftaran Member terbuka",
  ],
};
for (const [name, [change, problem]] of Object.entries(violations))
  test(`Member tidak lulus: ${name}`, () => {
    const problems = problemsAfter(LEGITIMATE + change, 15).split("\n");
    assert.deepEqual(problems, [`Sebelum: ${problem}`, `Sesudah: ${problem}`]);
  });

const mismatches = {
  "trigger hilang": ["DROP TRIGGER client_followups_kept", /definisi skema berbeda/],
  "tabel yang tidak dikenal": ["CREATE TABLE lain (id TEXT)", /definisi skema berbeda/],
  "izin peran diubah langsung": [
    "DELETE FROM role_permissions WHERE role_id = 'role-qa'",
    /izin peran berbeda/,
  ],
  "tidak ada Super Admin aktif": [
    "UPDATE users SET status = 'disabled' WHERE id = 'admin'",
    /tidak ada Super Admin aktif/,
  ],
  "akun Member sebelum fiturnya terpasang": [
    `INSERT INTO users (id, realm, email, email_normalized, full_name, status, created_at, updated_at)
     VALUES ('m', 'member', 'm@contoh.test', 'm@contoh.test', 'M', 'active', 1, 1)`,
    /sudah ada akun Member sebelum fiturnya terpasang/,
  ],
  "foreign key rusak": [
    "PRAGMA foreign_keys = OFF; DELETE FROM users WHERE id = 'qa'; PRAGMA foreign_keys = ON",
    /foreign key rusak/,
  ],
};

test("import menolak operasi file SQLite dan penggantian penyimpanan temporer", () => {
  const output = path.join(temporary, "fixture-output.sqlite").replaceAll("'", "''");
  for (const sql of [
    `ATTACH DATABASE '${output}' AS fixture;`,
    `VACUUM INTO '${output}';`,
    "PRAGMA temp_store = FILE;",
  ]) {
    assert.throws(() => loadBackup(sql), /Backup tidak bisa dimuat/);
    assert.equal(existsSync(output), false);
  }
});
for (const [name, [change, problem]] of Object.entries(mismatches))
  test(`tidak lulus: ${name}`, () => assert.match(problemsAfter(change), problem));

test("tidak lulus: migration yang mengubah, menghapus, atau menambah data lama", () => {
  const extra = (sql) =>
    rehearse(database(), [...MIGRATIONS, { name: "0099_uji.sql", sql }]).problems;
  assert.match(
    extra("UPDATE users SET full_name = 'X' WHERE id = 'qa';").join(),
    /users: 1 baris lama/,
  );
  assert.match(
    extra("DELETE FROM sessions WHERE user_id = 'qa';").join(),
    /sessions: 1 baris lama/,
  );
  assert.match(
    extra("INSERT INTO number_sequences VALUES ('uji', 1);").join(),
    /number_sequences: jumlah barisnya berubah/,
  );
});

test("berhenti: daftar migration tidak dikenal, atau migration gagal", () => {
  const db = database();
  db.exec("UPDATE d1_migrations SET name = '0010_lain.sql' WHERE id = 10");
  assert.throws(() => rehearse(db), /Daftar migration tidak dikenal/);
  const clash = database();
  clash.exec(`INSERT INTO roles (id, key, name, is_central, is_system, created_at)
    VALUES ('lain', 'member', 'Lain', 0, 0, 1)`);
  assert.throws(() => rehearse(clash), /Migration 0011_members.sql gagal/);
  // Yang gagal dibatalkan utuh.
  const table = "SELECT COUNT(*) AS n FROM sqlite_master WHERE name = 'members'";
  assert.equal(clash.prepare(table).get().n, 0);
});

test("perintahnya: memeriksa SHA-256 dan enkripsi, dan tidak pernah menampilkan isi data", () => {
  const file = path.join(temporary, "backup.sql");
  const run = (content, ...options) => {
    writeFileSync(file, content);
    const hash = createHash("sha256").update(content).digest("hex");
    const { status, stdout, stderr } = spawnSync(
      process.execPath,
      [
        "--no-warnings",
        "scripts/rehearse-backup.mjs",
        file,
        ...(options.length ? options : [hash]),
        "--data-sintetis",
      ],
      { cwd: new URL("..", import.meta.url), encoding: "utf8" },
    );
    assert.doesNotMatch(stdout + stderr, /Rahasia|contoh\.test|hash-/);
    return { status, output: stdout };
  };
  const good = dump(database());
  assert.match(run(good).output, /LULUS/);
  assert.equal(run(good).status, 0);
  assert.match(run(good, "0".repeat(64)).output, /BERHENTI: SHA-256/);
  const broken = run(`${good}\nINSERT INTO users VALUES ('Nama Rahasia');`);
  assert.match(broken.output, /BERHENTI: Backup tidak bisa dimuat/);
  assert.equal(broken.status, 1);

  writeFileSync(file, good);
  const hash = createHash("sha256").update(good).digest("hex");
  const plain = spawnSync(
    process.execPath,
    ["--no-warnings", "scripts/rehearse-backup.mjs", file, hash],
    {
      cwd: new URL("..", import.meta.url),
      encoding: "utf8",
    },
  );
  assert.match(plain.stdout, /BERHENTI: Berkas tidak terenkripsi/);
  assert.doesNotMatch(run(`${good}\nCREATE TABLE "Nama Rahasia" (id TEXT);`).output, /Rahasia/);
});

test("preflight-production.sql: nilai `harus` cocok sebelum dan sesudah, dan hanya membaca", () => {
  const text = readFileSync(new URL("preflight-production.sql", import.meta.url), "utf8");
  const queries = [
    ...text.matchAll(/^-- (\w+) (.+?) \| (.+)\n((?:--.*\n)*)([^-][\s\S]*?;)$/gm),
  ].map(([, id, when, note, , sql]) => ({
    id,
    when,
    expected: note.match(/^harus: (.+)$/)?.[1],
    sql,
  }));
  assert.deepEqual(
    queries.map(({ id }) => id),
    ["S1", "S2", "U1", "U2", "U3", "T1", "T2", "R1"],
  );
  const before = database();
  const upgraded = database();
  rehearse(upgraded);
  for (const { name } of MIGRATIONS.slice(10))
    upgraded.prepare("INSERT INTO d1_migrations (name) VALUES (?)").run(name);
  for (const { id, when, expected, sql } of queries) {
    assert.match(sql, /^(SELECT|PRAGMA foreign_key_check)/, id);
    for (const [label, db] of [
      ["sebelum", before],
      ["sesudah", upgraded],
    ]) {
      if (id === "R1" ? label === "sebelum" : !when.includes(label)) continue;
      const found = db
        .prepare(sql)
        .all()
        .map((row) => Object.values(row).join(" | "));
      if (expected === "tanpa baris") assert.deepEqual(found, [], id);
      else if (expected) assert.deepEqual(found, [expected], id);
      else assert.equal(found.length, 1, id);
    }
  }
});
