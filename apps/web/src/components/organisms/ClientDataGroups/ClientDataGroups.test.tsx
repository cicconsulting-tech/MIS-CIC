import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { ClientDataGroups } from "@/components/organisms/ClientDataGroups";

const operations = { dailyManager: { id: "o", label: "Pemilik" } };
const business = {
  ownership: null,
  legalForm: null,
  businessAge: null,
  city: null,
  employeeCount: 0,
  branchCount: null,
};

it("hanya menampilkan kelompok yang dikirim", () => {
  render(<ClientDataGroups groups={{ operations }} />);
  expect(screen.getAllByRole("region")).toHaveLength(1);
  expect(screen.getByRole("region", { name: "Operasional" })).toBeTruthy();
});

it("bidang usaha hanya disebut bila ringkasannya diterima", () => {
  const { rerender } = render(<ClientDataGroups groups={{ business }} />);
  expect(screen.queryByText("Bidang usaha")).toBeNull();
  rerender(<ClientDataGroups groups={{ business }} sector={null} />);
  expect(screen.getByText("Bidang usaha")).toBeTruthy();
});
