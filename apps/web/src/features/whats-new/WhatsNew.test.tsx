import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { type CanView, type ReleaseNote, visibleReleaseNotes } from "./release-notes";
import { WhatsNew } from "./WhatsNew";

const trigger = () => screen.getByRole("button", { name: /^What's New/ });
const panel = () => screen.getByRole("region", { name: "What's New" });
const markAll = () => screen.getByRole("button", { name: "Tandai semua sudah dibaca" });
const followUp = "Jadwal Follow Up klien";
const noAccess: CanView = () => false;
const readsClients: CanView = (permission, scope) =>
  permission === "clients.read" && scope === "all";
const readsFollowUp: CanView = (permission, scope) =>
  scope === "all" && (permission === "clients.read" || permission === "clients.notes.read");
const devices = "Perangkat yang sedang masuk";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

describe("What's New", () => {
  it("menampilkan indikator, lalu menyimpan status dibaca saat layar dimuat ulang", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<WhatsNew accountId="a" can={readsFollowUp} />);
    expect(trigger().getAttribute("aria-label")).toContain("belum dibaca");
    await user.click(trigger());
    expect(screen.getAllByText("Belum dibaca")).toHaveLength(2);
    await user.click(markAll());
    expect(screen.queryByText("Belum dibaca")).toBeNull();
    expect(markAll().getAttribute("aria-disabled")).toBe("true");
    expect(document.activeElement).toBe(markAll());
    expect(trigger().getAttribute("aria-label")).toBe("What's New");

    unmount();
    render(<WhatsNew accountId="a" can={readsFollowUp} />);
    expect(trigger().getAttribute("aria-label")).toBe("What's New");
  });

  it("memerlukan izin baca klien dan catatan dengan cakupan all", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<WhatsNew accountId="a" can={noAccess} />);
    await user.click(trigger());
    expect(screen.queryByText(followUp)).toBeNull();
    expect(screen.getByText(devices)).toBeTruthy();
    rerender(<WhatsNew accountId="a" can={readsClients} />);
    expect(screen.queryByText(followUp)).toBeNull();
    const hasPartialNotesScope: CanView = (permission, scope) =>
      readsClients(permission, scope) ||
      (permission === "clients.notes.read" && scope === "assigned");
    rerender(<WhatsNew accountId="a" can={hasPartialNotesScope} />);
    expect(screen.queryByText(followUp)).toBeNull();
    await user.click(markAll());
    rerender(<WhatsNew accountId="a" can={readsFollowUp} />);
    expect(screen.getByText(followUp)).toBeTruthy();
    expect(screen.getByText("Lihat jadwal dan status Follow Up di detail klien.")).toBeTruthy();
    expect(screen.getAllByText("Belum dibaca")).toHaveLength(1);
  });

  it("menutup panel saat akun berganti dan memulihkan status masing-masing akun", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<WhatsNew accountId="a" can={noAccess} />);
    await user.click(trigger());
    await user.click(markAll());

    rerender(<WhatsNew accountId="b" can={noAccess} />);
    expect(screen.queryByRole("region")).toBeNull();
    expect(trigger().getAttribute("aria-label")).toContain("belum dibaca");

    rerender(<WhatsNew accountId="a" can={noAccess} />);
    expect(trigger().getAttribute("aria-label")).toBe("What's New");
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("tetap berfungsi saat LocalStorage tidak bisa diakses tanpa membawa state ke akun lain", async () => {
    vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
      throw new DOMException("Blocked", "SecurityError");
    });
    const user = userEvent.setup();
    const { rerender } = render(<WhatsNew accountId="a" can={noAccess} />);
    await user.click(trigger());
    await user.click(markAll());
    expect(trigger().getAttribute("aria-label")).toBe("What's New");
    rerender(<WhatsNew accountId="b" can={noAccess} />);
    expect(trigger().getAttribute("aria-label")).toContain("belum dibaca");
  });

  it("memindahkan fokus saat dibuka dan mengembalikannya saat Escape", async () => {
    const user = userEvent.setup();
    render(
      <>
        <WhatsNew accountId="a" can={noAccess} />
        <button type="button">Menu akun</button>
      </>,
    );
    await user.tab();
    await user.keyboard("{Enter}");
    expect(document.activeElement).toBe(panel());
    await user.tab();
    expect(document.activeElement).toBe(markAll());
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(document.activeElement).toBe(trigger());

    await user.keyboard("[Space]");
    await user.tab();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Menu akun" }));
    expect(screen.queryByRole("region")).toBeNull();
  });

  it("mengurutkan tanggal terbaru dahulu tanpa mengubah sumber", () => {
    const note = { title: "Contoh", description: "Contoh", category: "Akun" };
    const notes: ReleaseNote[] = [
      { ...note, id: "first", releasedOn: "2026-01-10" },
      { ...note, id: "last", releasedOn: "2026-12-01" },
      { ...note, id: "middle", releasedOn: "2026-02-01" },
    ];
    expect(visibleReleaseNotes(notes, noAccess).map(({ id }) => id)).toEqual([
      "last",
      "middle",
      "first",
    ]);
    expect(notes[0]?.id).toBe("first");
  });
});
