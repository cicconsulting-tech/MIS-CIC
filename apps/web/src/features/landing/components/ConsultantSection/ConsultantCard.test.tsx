import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { ConsultantCard } from "./ConsultantCard";

const show = (expertise: string[], industries?: string[]) =>
  render(
    <ul>
      <ConsultantCard
        person={{
          name: "Contoh",
          place: "Kota Contoh",
          expertise,
          ...(industries && { industries }),
        }}
      />
    </ul>,
  );
const groupOf = (title: string) => within(screen.getByText(title).parentElement as HTMLElement);

it("memisahkan Spesialisasi dan Bidang Industri", () => {
  show(["SDM", "Pemasaran"], ["Kuliner"]);
  expect(groupOf("Spesialisasi").getByText("SDM")).toBeTruthy();
  expect(groupOf("Spesialisasi").getByText("Pemasaran")).toBeTruthy();
  expect(groupOf("Spesialisasi").queryByText("Kuliner")).toBeNull();
  expect(groupOf("Bidang Industri").getByText("Kuliner")).toBeTruthy();
});

it.each([
  [["SDM"], [], "Bidang Industri"],
  [["SDM"], undefined, "Bidang Industri"],
  [[], ["Kuliner"], "Spesialisasi"],
])("menyembunyikan bagian yang kosong (%j, %j)", (expertise, industries, hidden) => {
  show(expertise, industries);
  expect(screen.queryByText(hidden)).toBeNull();
  expect(screen.getAllByRole("term")).toHaveLength(1);
});
