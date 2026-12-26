import { act, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "@/app/query-client";
import { denied, meData, openApp } from "../../../test/render-app";

/**
 * Cookie sesi dipakai bersama semua tab, jadi yang masuk menurut server bisa sudah berganti selagi
 * `/me` di tab ini masih menyebut pengguna sebelumnya. Server tiruan di sini memeriksa penandanya
 * seperti `sameActor`.
 */
const URL = "/api/v1/dashboard/summary";
const CENTRAL = ["clients.read", "clients.notes.read", "consultants.read"];
type Person = ReturnType<typeof meData>;
const QA = meData("qa-a", "Dimas", ["clients.read", "consultants.read"]);
const MARKETING = meData("mkt-b", "Eka", CENTRAL);
const ok = (data: unknown) => Response.json({ data });

const none = { total: 0, items: [] };
const summaryOf = ({ id, name, scopes }: Person) => {
  const seesNotes = scopes["clients.notes.read"] === "all";
  const next = {
    clientId: `klien-${id}`,
    code: "CIC-C-0001",
    businessName: `Rahasia ${name}`,
    stage: "Lead masuk",
    dueOn: "2026-12-20",
  };
  return {
    today: "2026-12-27",
    clients: {
      newThisWeek: 1,
      agreement: { reached: 0, total: 1 },
      stages: [{ key: "lead_in", label: `Tahap ${name}`, total: 1, isOnBoard: true }],
      ...(seesNotes && {
        followUps: { never: 0, overdue: 1, mine: { today: 0, overdue: 1, next } },
      }),
    },
    ...(seesNotes && {
      agenda: { until: "2027-01-06", overdue: none, today: none, upcoming: none },
    }),
  };
};
const mismatch = () => denied(409, "ACTOR_MISMATCH", "Akun yang masuk sudah berganti.");
const senders = () =>
  vi
    .mocked(fetch)
    .mock.calls.filter(([url]) => String(url) === URL)
    .map(([, init]) => new Headers(init?.headers).get("X-Expected-Actor"));

let stopWatching = () => {};
afterEach(() => stopWatching());

function setup(shown: Person, session: Person) {
  const client = createQueryClient();
  const server = {
    session,
    /** Yang dijawab `/me`. */
    me: shown,
    reply: (sender: string | null): Response | Promise<Response> =>
      sender === server.session.id ? ok(summaryOf(server.session)) : mismatch(),
  };
  /** Setiap saat isi satu orang tampil di bawah nama orang lain. */
  const mixed: string[] = [];
  const watcher = new MutationObserver(() => {
    const text = document.body.textContent ?? "";
    for (const [reader, other] of [
      [QA, MARKETING],
      [MARKETING, QA],
    ] as const)
      if (text.includes(`Selamat datang, ${reader.name}`) && text.includes(`Tahap ${other.name}`))
        mixed.push(`${other.name} di layar ${reader.name}`);
  });
  watcher.observe(document.body, { childList: true, subtree: true, characterData: true });
  stopWatching = () => watcher.disconnect();
  openApp(
    "/app",
    {
      // Jawaban pertama bisa sudah usang saat tiba; berikutnya menurut cookie.
      "GET /api/v1/me": () => {
        const answer = ok(server.me);
        server.me = server.session;
        return answer;
      },
      [`GET ${URL}`]: () => server.reply(senders().at(-1) ?? null),
    },
    client,
  );
  const cached = () =>
    JSON.stringify(
      client
        .getQueryCache()
        .findAll({ queryKey: ["dashboard"] })
        .map(({ state }) => state.data),
    );
  const refreshMe = () => act(() => client.invalidateQueries({ queryKey: ["me"] }));
  return { client, server, mixed, cached, refreshMe };
}
const greeting = ({ name }: Person) =>
  screen.findByRole("heading", { name: `Selamat datang, ${name}` });

describe("akun yang masuk berganti di tab lain", () => {
  it.each([
    ["QA lalu Marketing", QA, MARKETING],
    ["Marketing lalu QA", MARKETING, QA],
  ])("%s, sedangkan /me belum tahu: tidak pernah tampil di bawah nama lama", async (_, a, b) => {
    const { mixed, cached } = setup(a, b);
    await greeting(b);
    expect(await screen.findByText(`Tahap ${b.name}`)).toBeTruthy();
    expect(mixed).toEqual([]);
    // Permintaan A tidak diulang atas nama B; layar B yang baru memintanya sendiri.
    expect(senders()).toEqual([a.id, b.id]);
    expect(cached()).not.toContain(`Tahap ${a.name}`);
  });

  it("jawaban A yang terlambat dibuang sesudah layarnya milik B", async () => {
    let answer: (response: Response) => void = () => {};
    const { server, mixed, cached, refreshMe } = setup(MARKETING, MARKETING);
    const byIdentity = server.reply;
    server.reply = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    await waitFor(() => expect(senders()).toHaveLength(1));
    server.session = QA;
    server.me = QA;
    server.reply = byIdentity;
    await refreshMe();
    await greeting(QA);
    await act(async () => answer(ok(summaryOf(MARKETING))));
    expect(await screen.findByText("Tahap Dimas")).toBeTruthy();
    expect(screen.queryByText(/Rahasia Eka|Tahap Eka/)).toBeNull();
    expect(cached()).not.toContain("Eka");
    expect(mixed).toEqual([]);
  });

  it("ringkasan A yang sudah tampil dibuang begitu akunnya berganti", async () => {
    const { server, mixed, cached, refreshMe } = setup(MARKETING, MARKETING);
    await screen.findByText("Rahasia Eka");
    server.session = QA;
    server.me = QA;
    await refreshMe();
    expect(await screen.findByText("Tahap Dimas")).toBeTruthy();
    expect(screen.queryByText("Rahasia Eka")).toBeNull();
    expect(cached()).not.toContain("Eka");
    expect(mixed).toEqual([]);
  });

  it("izin dicabut selagi menunggu: jawaban dengan izin lama tidak dipakai", async () => {
    let answer: (response: Response) => void = () => {};
    const { server, cached, refreshMe } = setup(MARKETING, MARKETING);
    const byIdentity = server.reply;
    server.reply = () =>
      new Promise((resolve) => {
        answer = resolve;
      });
    await waitFor(() => expect(senders()).toHaveLength(1));
    const limited = meData(MARKETING.id, MARKETING.name, ["clients.read"]);
    server.session = limited;
    server.me = limited;
    server.reply = byIdentity;
    await refreshMe();
    await act(async () => answer(ok(summaryOf(MARKETING))));
    expect(await screen.findByText("Tahap Eka")).toBeTruthy();
    expect(screen.queryByText("Rahasia Eka")).toBeNull();
    expect(screen.queryByRole("region", { name: "Agenda terdekat" })).toBeNull();
    expect(cached()).not.toContain("Rahasia");
  });

  it("server yang terus menolak: galatnya tampil, dan tidak berputar", async () => {
    const { server, cached } = setup(QA, QA);
    server.reply = mismatch;
    expect(await screen.findByText(/Akun yang masuk sudah berganti/)).toBeTruthy();
    await act(async () => {});
    expect(senders().length).toBeLessThanOrEqual(2);
    expect(new Set(senders())).toEqual(new Set([QA.id]));
    expect(cached()).not.toContain("Tahap");
  });
});
