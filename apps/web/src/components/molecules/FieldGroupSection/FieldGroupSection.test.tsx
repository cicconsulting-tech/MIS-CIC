import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { DescriptionItem } from "@/components/molecules/DescriptionList";
import { FieldGroupSection } from "@/components/molecules/FieldGroupSection";

it("judulnya menamai bagiannya", () => {
  render(
    <FieldGroupSection title="SDM">
      <DescriptionItem label="Skema imbalan">Gaji tetap</DescriptionItem>
    </FieldGroupSection>,
  );
  expect(within(screen.getByRole("region", { name: "SDM" })).getByText("Gaji tetap")).toBeTruthy();
});
