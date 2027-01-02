import { EXPECTED_ACTOR_HEADER } from "@cic/contracts";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { denied, meData, openApp, type Replies } from "../../../../../test/render-app";

const API = "/api/v1/me/consultant-profile";
const STORAGE = "https://api.cloudinary.com/v1_1/awan-uji/image/upload";
const PHOTO = "https://res.cloudinary.com/awan-uji/image/authenticated/s--abcdefgh--/foto.jpg";
const UPLOAD_ID = "3f0c3a52-6f0e-4a8e-9c1b-0f6f3d9d1a11";
const PROFILE = {
  id: "c1",
  code: "CIC-K-0001",
  name: "Rahma Contoh",
  nickname: "Rahma",
  gender: "female",
  cityCode: "3201",
  cityName: "Kabupaten Bogor",
  provinceCode: "32",
  provinceName: "Jawa Barat",
  classOriginOptionId: "o1",
  classOriginLabel: "AKBS",
  cohortOptionId: "b1",
  cohortLabel: "AKBS Angkatan 3",
  expertiseIds: ["e1"],
  expertise: ["Pemasaran"],
  businessSectorIds: [],
  businessSectors: [],
  serviceProvinceCodes: ["32"],
  serviceProvinces: ["Jawa Barat"],
  currentActivity: null,
  joinedOn: "2026-01-15",
  isAvailable: true,
  archivedAt: null,
  version: 4,
  email: "rahma@contoh.test",
  phoneE164: null,
  personalMeetingUrl: null,
  canChangePhoto: true,
};
const json = (data: unknown, status = 200) => Response.json({ data }, { status });

const open = (profile: object = {}, replies: Replies = {}) =>
  openApp("/app/profil", {
    "GET /api/v1/me": () =>
      json(meData("u1", "Rahma", ["consultants.read:own", "consultants.manage:own"])),
    [`GET ${API}`]: () => json({ ...PROFILE, ...profile }),
    [`POST ${API}/photo/uploads`]: () =>
      json(
        { uploadId: UPLOAD_ID, url: STORAGE, fields: { public_id: "p1", signature: "s1" } },
        201,
      ),
    [`POST ${STORAGE}`]: () => Response.json({ public_id: "p1" }),
    [`PUT ${API}/photo`]: () => json({ uploadId: UPLOAD_ID }),
    ...replies,
  });
const calls = (method: string, url: string) =>
  vi.mocked(fetch).mock.calls.filter(([to, init]) => String(to) === url && init?.method === method);
const pick = async (file = new File(["x"], "asli.png", { type: "image/png" })) => {
  const input = await screen.findByLabelText("Pilih foto profil");
  await userEvent.setup({ applyAccept: false }).upload(input, file);
};
const dialog = () => screen.findByRole("dialog", { name: "Atur foto profil" });
const save = async () =>
  userEvent.click(within(await dialog()).getByRole("button", { name: "Simpan foto" }));

const draw = vi.fn();
const close = vi.fn();
beforeEach(() => {
  draw.mockClear();
  close.mockClear();
  // jsdom tidak menggambar; yang diuji di sini potongannya, dan hasil gambarnya di browser.
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn(async () => ({ width: 800, height: 600, close })),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    fillRect: () => {},
    drawImage: draw,
  } as never);
  vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((done) =>
    done(new Blob(["potongan"], { type: "image/jpeg" })),
  );
});

describe("foto profil sendiri", () => {
  it("dipotong, dikirim langsung ke penyimpanan tanpa sesi, lalu dikonfirmasi", async () => {
    open();
    await pick();
    const inside = within(await dialog());
    expect(inside.getByRole("img", { name: "Pratinjau foto profil" })).toBeTruthy();
    expect(draw.mock.lastCall?.slice(1, 5)).toEqual([100, 0, 600, 600]);
    await save();
    expect(await screen.findByText("Foto profil disimpan.")).toBeTruthy();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(close).toHaveBeenCalled();

    const [, init] = calls("POST", STORAGE)[0] ?? [];
    expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
    expect(init?.headers).toBeUndefined();
    const body = init?.body as FormData;
    expect([body.get("public_id"), body.get("signature")]).toEqual(["p1", "s1"]);
    expect((body.get("file") as File).type).toBe("image/jpeg");
    const [, confirm] = calls("PUT", `${API}/photo`)[0] ?? [];
    expect(JSON.parse(String(confirm?.body))).toEqual({ uploadId: UPLOAD_ID });
    expect(new Headers(confirm?.headers).get(EXPECTED_ACTOR_HEADER)).toBe("u1");
  });

  it.each([
    ["GIF", new File(["x"], "a.gif", { type: "image/gif" }), /JPG, PNG, atau WebP/],
    [
      "lebih dari 2 MB",
      new File([new Uint8Array(2 * 1024 * 1024 + 1)], "a.png", { type: "image/png" }),
      /paling besar 2 MB/,
    ],
  ])("menolak %s sebelum membuka pengatur foto", async (_name, file, message) => {
    open();
    await pick(file);
    expect((await screen.findByRole("alert")).textContent).toMatch(message);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("berkas rusak disebut, bukan diam saja", async () => {
    vi.mocked(createImageBitmap).mockRejectedValueOnce(new Error("rusak"));
    open();
    await pick();
    expect((await screen.findByRole("alert")).textContent).toMatch(/tidak bisa dibaca/);
  });

  it("unggahan gagal: pesannya tampil, potongannya tetap, dan bisa diulang", async () => {
    let attempt = 0;
    open(
      {},
      {
        [`POST ${STORAGE}`]: () => {
          attempt += 1;
          return attempt === 1 ? new Response("", { status: 500 }) : Response.json({});
        },
      },
    );
    await pick();
    await save();
    expect((await within(await dialog()).findByRole("alert")).textContent).toMatch(
      /gagal diunggah/,
    );
    expect(calls("PUT", `${API}/photo`)).toHaveLength(0);
    await save();
    expect(await screen.findByText("Foto profil disimpan.")).toBeTruthy();
  });

  it("konfirmasi gagal: pengulangan tidak mengirim berkasnya lagi", async () => {
    let attempt = 0;
    open(
      {},
      {
        [`PUT ${API}/photo`]: () => {
          attempt += 1;
          return attempt === 1
            ? denied(502, "EXTERNAL_SERVICE", "Penyimpanan foto terganggu.")
            : json({ uploadId: UPLOAD_ID });
        },
      },
    );
    await pick();
    await save();
    expect(await within(await dialog()).findByText("Penyimpanan foto terganggu.")).toBeTruthy();
    await save();
    expect(await screen.findByText("Foto profil disimpan.")).toBeTruthy();
    expect(calls("POST", STORAGE)).toHaveLength(1);
  });

  it("menampilkan foto, kembali ke inisial bila gagal dimuat, dan menghapusnya", async () => {
    const remove = vi.fn(() => new Response(null, { status: 204 }));
    open({ photoUrl: PHOTO }, { [`DELETE ${API}/photo`]: remove });
    await screen.findByRole("button", { name: "Ganti foto" });
    const image = document.querySelector(`img[src="${PHOTO}"]`) as Element;
    expect(image.getAttribute("referrerpolicy")).toBe("no-referrer");
    fireEvent.error(image);
    expect(document.querySelector(`img[src="${PHOTO}"]`)).toBeNull();
    expect(screen.getByText("RC")).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Hapus foto" }));
    const confirm = within(await screen.findByRole("dialog", { name: "Hapus foto profil?" }));
    await userEvent.click(confirm.getByRole("button", { name: "Hapus foto" }));
    await waitFor(() => expect(remove).toHaveBeenCalledOnce());
    expect(await screen.findByText("Foto profil dihapus.")).toBeTruthy();
  });

  it("tombolnya tidak ada bila server tidak mengizinkan", async () => {
    open({ canChangePhoto: false });
    await screen.findByRole("button", { name: "Ubah profil" });
    expect(screen.queryByRole("button", { name: "Unggah foto" })).toBeNull();
  });
});
