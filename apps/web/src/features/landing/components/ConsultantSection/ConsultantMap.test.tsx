import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import svg from "../../assets/indonesia-provinces.svg?raw";
import { ConsultantMap, parseMap } from "./ConsultantMap";

const map = { url: "/peta.svg", credit: "Peta contoh.", creditHref: "https://example.test/" };

describe("peta provinsi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("berkas peta memuat 34 bentuk dengan kode provinsi unik dan titik angka di dalam gambar", () => {
    const geometry = parseMap(svg);
    expect(geometry?.viewBox).toBe("0 0 992 376");
    const shapes = geometry?.shapes ?? [];
    expect(shapes).toHaveLength(34);
    const codes = shapes.flatMap((shape) => shape.codes);
    expect(new Set(codes).size).toBe(codes.length);
    // 34 bentuk 2017 ditambah empat kode pemekaran 2022 = 38 provinsi.
    expect(codes).toHaveLength(38);
    for (const { codes: own, label, d } of shapes) {
      expect(own[0]).toMatch(/^\d{2}$/);
      expect(d).toMatch(/^M/);
      expect(label[0]).toBeGreaterThan(0);
      expect(label[0]).toBeLessThan(992);
      expect(label[1]).toBeGreaterThan(0);
      expect(label[1]).toBeLessThan(376);
    }
    expect(shapes.find((shape) => shape.codes[0] === "91")?.codes).toEqual([
      "91",
      "93",
      "94",
      "95",
    ]);
    expect(shapes.find((shape) => shape.codes[0] === "92")?.codes).toEqual(["92", "96"]);
  });

  it("menolak berkas yang bukan peta", () => {
    expect(parseMap("<html><body>bukan</body></html>")).toBeUndefined();
    expect(
      parseMap('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"></svg>'),
    ).toBeUndefined();
  });

  it("menjumlahkan provinsi pemekaran ke bentuk induknya dan menampilkan atribusi", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(svg, { headers: { "content-type": "image/svg+xml" } })),
    );
    render(
      <ConsultantMap
        map={map}
        counts={
          new Map([
            ["Papua", 1],
            ["Papua Tengah", 2],
            ["Sumatera Barat", 5],
          ])
        }
        provinces={["Papua", "Papua Tengah", "Sumatera Barat"]}
        selected=""
        onSelect={vi.fn()}
        onBrowse={vi.fn()}
      />,
    );
    expect(await screen.findByRole("group", { name: /Peta interaktif/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /^Papua: 3 konsultan/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Sumatera Barat: 5 konsultan" })).toBeTruthy();
    expect(document.querySelectorAll("svg circle")).toHaveLength(2);
    expect(screen.getByText(/Peta contoh\./)).toBeTruthy();
    expect(vi.mocked(fetch)).toHaveBeenCalledWith("/peta.svg", expect.anything());
  });

  it("tanpa peta tidak meminta apa pun dan menampilkan keterangan", () => {
    render(
      <ConsultantMap
        counts={new Map()}
        provinces={[]}
        selected=""
        onSelect={vi.fn()}
        onBrowse={vi.fn()}
      />,
    );
    expect(screen.getByText("Peta belum dapat ditampilkan.")).toBeTruthy();
    expect(vi.mocked(fetch)).not.toHaveBeenCalled();
  });
});
