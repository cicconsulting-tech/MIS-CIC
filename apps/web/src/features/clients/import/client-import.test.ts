import { CLIENT_IMPORT_COLUMNS, importTemplate } from "@cic/contracts";
import { describe, expect, it } from "vitest";
import { previewClientImport } from "./client-import";

const file = (change: Record<string, string> = {}) => {
  const row: Record<string, string> = {
    nama_usaha: "Toko Contoh",
    nama_pemilik: "Pemilik Contoh",
    wa_pemilik: "+62 000 0000 0001",
    ...change,
  };
  return `${importTemplate(CLIENT_IMPORT_COLUMNS)}${CLIENT_IMPORT_COLUMNS.map(({ header }) => row[header] ?? "").join(",")}`;
};
const first = (change?: Record<string, string>) => {
  const preview = previewClientImport(file(change));
  if (!preview.ok) throw new Error("Berkas ditolak");
  return preview.rows[0];
};

describe("berkas impor klien", () => {
  it("cukup tiga kolom wajib; yang lain kosong", () => {
    expect(first()).toEqual({
      line: 2,
      status: "ready",
      data: {
        businessName: "Toko Contoh",
        ownerName: "Pemilik Contoh",
        ownerPhoneE164: "+6200000000001",
        ownerPosition: null,
        sectorCode: null,
        ownershipCode: null,
        legalFormCode: null,
        businessAgeCode: null,
        cityCode: null,
        employeeCount: null,
        branchCount: null,
        sourceCode: null,
        originStage: null,
        allowSamePhone: false,
      },
    });
  });

  it("menormalkan kode, kota, angka, tahap, dan persetujuan", () => {
    expect(
      first({
        kode_bidang_usaha: "Kuliner",
        kode_kota: "32.01",
        jumlah_karyawan: "12",
        tahap_asal: "Lead masuk",
        wa_sama_disetujui: "YA",
      }),
    ).toMatchObject({
      status: "ready",
      data: {
        sectorCode: "kuliner",
        cityCode: "3201",
        employeeCount: 12,
        originStage: "lead_in",
        allowSamePhone: true,
      },
    });
  });

  it.each([
    [{ nama_usaha: "" }, "nama_usaha", "required"],
    [{ wa_pemilik: "6.28E+12" }, "wa_pemilik", "invalid"],
    [{ wa_pemilik: "0812345678" }, "wa_pemilik", "invalid"],
    [{ jumlah_karyawan: "1.200" }, "jumlah_karyawan", "invalid"],
    [{ tahap_asal: "sudah lama" }, "tahap_asal", "invalid"],
    [{ wa_sama_disetujui: "mungkin" }, "wa_sama_disetujui", "invalid"],
    [{ nama_pemilik: "=1+1" }, "nama_pemilik", "formula"],
  ])("menolak %o di kolomnya", (change, column, kind) => {
    expect(first(change as Record<string, string>)).toMatchObject({
      status: "failed",
      issues: [{ column, kind }],
    });
  });
});
