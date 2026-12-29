import { env } from "cloudflare:workers";
import {
  type CreateConsultationRequest,
  clientPageSchema,
  currentConsultationForm,
  EXPECTED_ACTOR_HEADER,
  errorResponseSchema,
  ownRequestsResponseSchema,
  type RequestAnswers,
  requestSavedResponseSchema,
} from "@cic/contracts";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp } from "../src/app";
import { hashToken } from "../src/modules/identity/application/tokens";
import { prepareClients, read, request } from "./client-api";
import { move, sql } from "./client-fixtures";
import { addUser } from "./fixtures";

const app = createApp();
const SECRET = "RAHASIA-JAWABAN";
const answers: RequestAnswers = {
  ownerName: "Pemilik Contoh",
  whatsapp: "+62 000 0000 0001",
  businessName: "Usaha Contoh",
  understandsInitialSession: true,
};
const full: RequestAnswers = {
  ...answers,
  city: "3201",
  employeeCount: 3,
  dailyManagers: ["owner", "family"],
  hasDebt: "yes",
  debtRemaining: 1_000_000,
  currentContracts: SECRET,
  reason: "",
};
const input = (changes: Partial<CreateConsultationRequest> = {}): CreateConsultationRequest => ({
  requestId: crypto.randomUUID(),
  programKey: "ibc",
  formVersion: currentConsultationForm()?.version ?? "",
  answers,
  ...changes,
});

let sequence = 0;
type Options = { consent?: boolean; complete?: boolean };
/** Klien tidak bisa dihapus, jadi setiap test memakai member baru. */
async function addMember({ consent = true, complete = true }: Options = {}) {
  sequence += 1;
  const id = `anggota-${sequence}`;
  await addUser({ id, realm: "member", roles: ["role-member"] });
  await sql(
    "INSERT INTO members (id, user_id, city_code, created_at, updated_at) VALUES (?, ?, ?, 1, 1)",
    `profil-${id}`,
    id,
    complete ? "3202" : null,
  ).run();
  await sql("UPDATE users SET phone_e164 = '+620000000009' WHERE id = ?", id).run();
  if (consent)
    await sql(
      `INSERT INTO consent_records (id, user_id, purpose, policy_version, granted_at)
       VALUES (?, ?, 'service_processing', 'contoh', 1)`,
      `setuju-${id}`,
      id,
    ).run();
  await sql(
    "INSERT INTO sessions (id_hash, user_id, created_at, last_seen_at, expires_at) VALUES (?, ?, ?, ?, ?)",
    await hashToken(`sesi-${id}`),
    id,
    Date.now(),
    Date.now(),
    Date.now() + 3_600_000,
  ).run();
  return id;
}
const call = (user: string, body?: unknown, bindings: Partial<Record<keyof Env, unknown>> = {}) =>
  app.request(
    "/api/v1/portal/requests",
    {
      method: body === undefined ? "GET" : "POST",
      headers: {
        "Content-Type": "application/json",
        "Sec-Fetch-Site": "same-origin",
        Cookie: `__Host-cic_session=sesi-${user}`,
        [EXPECTED_ACTOR_HEADER]: user,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    { ...env, ...bindings } as Env,
  );
const submit = async (user: string, body: unknown = input(), status = 201) => {
  const response = await call(user, body);
  expect(response.status, await response.clone().text()).toBe(status);
  return requestSavedResponseSchema.parse(await response.json()).data;
};
const own = async (user: string) =>
  ownRequestsResponseSchema.parse(await (await call(user)).json()).data;
const rejects = async (user: string, body: unknown, status: number) => {
  const before = await totals();
  const response = await call(user, body);
  expect(response.status, await response.clone().text()).toBe(status);
  expect(await totals()).toEqual(before);
  return errorResponseSchema.parse(await response.json()).error;
};
const totals = () =>
  sql(`SELECT (SELECT COUNT(*) FROM clients) AS clients,
    (SELECT COUNT(*) FROM client_stage_history) AS history,
    (SELECT COUNT(*) FROM consultation_requests) AS requests,
    (SELECT COUNT(*) FROM consultation_request_answers) AS answers,
    (SELECT COUNT(*) FROM audit_logs) AS audits,
    (SELECT last_value FROM number_sequences WHERE scope_key = 'client') AS number`).first();
const clientsOf = async (user: string) =>
  (
    await sql(
      "SELECT c.* FROM clients c JOIN members m ON m.id = c.member_id WHERE m.user_id = ?",
      user,
    ).all<Record<string, unknown>>()
  ).results;

let member: string;
beforeEach(async () => {
  await prepareClients();
  member = await addMember();
});

describe("pengajuan pertama", () => {
  it("membuat satu klien di Lead masuk, dan hanya menyalin empat isian", async () => {
    const { id } = await submit(member, input({ answers: full }));
    const [client, ...others] = await clientsOf(member);
    expect(others).toEqual([]);
    expect(client).toMatchObject({
      business_name: "Usaha Contoh",
      owner_name: "Pemilik Contoh",
      owner_phone_e164: "+6200000000001",
      city_code: "3201",
      crm_stage_id: "stage-lead-in",
      intake_source_id: "source-member",
      qualification: "needs_data",
      created_by: member,
      employee_count: null,
      revenue_range_option_id: null,
      capital_source_option_id: null,
    });
    const { results } = await sql(
      "SELECT section_key, answers_json FROM consultation_request_answers WHERE request_id = ?",
      id,
    ).all<{ section_key: string; answers_json: string }>();
    expect(
      Object.fromEntries(results.map((row) => [row.section_key, JSON.parse(row.answers_json)])),
    ).toEqual({
      applicant: { ownerName: "Pemilik Contoh", whatsapp: "+62 000 0000 0001", city: "3201" },
      business: { businessName: "Usaha Contoh", employeeCount: 3 },
      operations: { dailyManagers: ["owner", "family"] },
      finance: { hasDebt: "yes", debtRemaining: 1_000_000 },
      sharia: { currentContracts: SECRET },
      consent: { understandsInitialSession: true },
    });
  });

  it("memakai kota dari profil bila tidak diisi", async () => {
    await submit(member);
    expect((await clientsOf(member))[0]).toMatchObject({ city_code: "3202" });
  });

  it("muncul di daftar klien Tim Pusat, dan langkahnya mengikuti papan CRM", async () => {
    expect(await own(member)).toMatchObject({ step: null, requests: [] });
    await submit(member);
    const client = String((await clientsOf(member))[0]?.id);
    const list = await request("operations", "POST", "/clients/search", {
      source: "source-member",
      pageSize: 50,
    });
    expect(clientPageSchema.parse(await list.json()).data.map(({ id }) => id)).toContain(client);
    expect((await own(member)).step).toBe("request");
    await addUser({ id: "pembuat" }).catch(() => {});
    await move(client, "lead_in", "follow_up");
    expect((await own(member)).step).toBe("follow_up");
    await move(client, "follow_up", "lost");
    expect((await own(member)).step).toBeNull();
  });

  it("nama member tidak bocor lewat pembuat dan riwayat kepada yang tidak melihat pemilik", async () => {
    await submit(member);
    const client = String((await clientsOf(member))[0]?.id);
    for (const role of ["qa", "operations"] as const) {
      const detail = await read(role, client);
      expect(JSON.stringify(detail)).not.toContain(`Nama ${member}`);
      const stages = await (await request(role, "GET", `/clients/${client}/stages`)).text();
      expect(stages).toContain('"changedBy":"Member"');
      expect(stages).not.toContain(`Nama ${member}`);
    }
    expect(JSON.stringify(await read("qa", client))).not.toContain("Pemilik Contoh");
  });
});

describe("pengajuan berikutnya", () => {
  it("memakai klien yang sama tanpa mengubah data atau tahapnya", async () => {
    await submit(member);
    const before = await clientsOf(member);
    await submit(
      member,
      input({ programKey: "pre_assessment", answers: { ...answers, businessName: "Nama Lain" } }),
    );
    expect(await clientsOf(member)).toEqual(before);
    const { requests } = await own(member);
    expect(requests.map(({ programName, status }) => [programName, status]).sort()).toEqual([
      ["Initial Business Check", "submitted"],
      ["Pre-Assessment", "submitted"],
    ]);
  });

  it("kiriman ulang mengembalikan yang sama, juga saat bersamaan", async () => {
    const body = input();
    const results = await Promise.all([call(member, body), call(member, body), call(member, body)]);
    const saved = await Promise.all(
      results.map(async (response) => requestSavedResponseSchema.parse(await response.json()).data),
    );
    expect(new Set(saved.map(({ id }) => id)).size).toBe(1);
    expect(results.map(({ status }) => status).sort()).toEqual([200, 200, 201]);
    expect(await submit(member, body, 200)).toEqual({ status: "existing", id: saved[0]?.id });
    expect((await own(member)).requests).toHaveLength(1);
  });

  it("dua pengajuan pertama yang berbeda dan bersamaan tetap satu klien", async () => {
    const both = await Promise.all([call(member, input()), call(member, input())]);
    expect(both.map(({ status }) => status)).toEqual([201, 201]);
    expect(await clientsOf(member)).toHaveLength(1);
    expect((await own(member)).requests).toHaveLength(2);
  });
});

describe("ditolak tanpa menyimpan apa pun", () => {
  it("profil dasar belum lengkap", async () => {
    const error = await rejects(await addMember({ complete: false }), input(), 422);
    expect(error.message).toMatch(/Lengkapi profil/);
  });

  it("tanpa persetujuan data, atau persetujuannya sudah ditarik", async () => {
    const without = await addMember({ consent: false });
    expect((await rejects(without, input(), 422)).message).toMatch(/persetujuan pemrosesan data/);
    await sql("UPDATE consent_records SET withdrawn_at = 2 WHERE user_id = ?", member).run();
    await rejects(member, input(), 422);
  });

  it("persetujuan ditarik tepat sebelum disimpan", async () => {
    const batch = env.DB.batch.bind(env.DB);
    const spy = vi.spyOn(env.DB, "batch").mockImplementationOnce(async (statements) => {
      await sql("UPDATE consent_records SET withdrawn_at = 2 WHERE user_id = ?", member).run();
      return batch(statements) as never;
    });
    try {
      await rejects(member, input(), 409);
    } finally {
      spy.mockRestore();
    }
  });

  it("versi formulir lama", async () => {
    await rejects(member, input({ formVersion: "lama" }), 409);
  });

  it("menyebut setiap isian yang salah memakai kunci pertanyaannya", async () => {
    const { whatsapp: _, ...incomplete } = answers;
    const wrong = { ...incomplete, city: "9999", debtRemaining: 5 };
    const error = await rejects(member, input({ answers: wrong }), 400);
    expect(Object.keys(error.fields ?? {}).sort()).toEqual(["city", "debtRemaining", "whatsapp"]);
  });

  it("layanan yang tidak lagi bisa diajukan", async () => {
    await sql("UPDATE programs SET is_requestable = 0 WHERE key = 'ibc'").run();
    try {
      expect((await rejects(member, input(), 400)).fields).toHaveProperty("programKey");
      expect((await own(member)).programs.map(({ key }) => key)).not.toContain("ibc");
    } finally {
      await sql("UPDATE programs SET is_requestable = 1 WHERE key = 'ibc'").run();
    }
  });

  it.each(["memberId", "clientId", "status", "userId"])("%s dari luar", async (field) => {
    await rejects(member, { ...input(), [field]: "x" }, 400);
  });

  it("di production, juga untuk member yang memenuhi semua syarat", async () => {
    const before = await totals();
    const production = { APP_ENV: "production" };
    const response = await call(member, input(), production);
    expect(response.status).toBe(422);
    expect(await totals()).toEqual(before);
    const list = await (await call(member, undefined, production)).json();
    expect(ownRequestsResponseSchema.parse(list).data.formVersion).toBeNull();
  });
});

describe("privasi", () => {
  it("member hanya melihat miliknya, tanpa jawaban atau data internal", async () => {
    const { id } = await submit(member, input({ answers: full }));
    const other = await addMember();
    await submit(other);
    expect((await own(other)).requests.map((item) => item.id)).not.toContain(id);
    const text = await (await call(member)).text();
    for (const hidden of [SECRET, "CIC-C-", "qualification", "Pemilik Contoh"])
      expect(text).not.toContain(hidden);
  });

  it.each(["super-admin", "management", "operations", "qa", "marketing", "consultant"] as const)(
    "%s ditolak di kedua alamat",
    async (role) => {
      expect((await request(role, "GET", "/portal/requests")).status).toBe(403);
      expect((await request(role, "POST", "/portal/requests", input())).status).toBe(403);
    },
  );

  it("jawaban tidak masuk ke audit atau catatan server, juga saat ditolak", async () => {
    const written: unknown[] = [];
    const spies = (["log", "info", "warn", "error"] as const).map((name) =>
      vi.spyOn(console, name).mockImplementation((...args) => void written.push(...args)),
    );
    try {
      const { id } = await submit(member, input({ answers: full }));
      await call(member, input({ answers: { ...full, hasDebt: SECRET } }));
      const { results } = await sql(
        "SELECT action, entity_id, metadata_json FROM audit_logs WHERE actor_user_id = ? ORDER BY id",
        member,
      ).all<{ action: string; entity_id: string; metadata_json: string }>();
      expect(results.map(({ action }) => action)).toEqual([
        "client.created",
        "consultation-request.created",
      ]);
      expect(results[1]).toMatchObject({ entity_id: id, metadata_json: '{"program":"ibc"}' });
      const seen = JSON.stringify([results, written]);
      for (const value of [SECRET, "Usaha Contoh", "Pemilik Contoh", "1000000", "0000001"])
        expect(seen).not.toContain(value);
    } finally {
      for (const spy of spies) spy.mockRestore();
    }
  });
});
