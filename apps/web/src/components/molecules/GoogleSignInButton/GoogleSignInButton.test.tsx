import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { GoogleSignInButton } from "./GoogleSignInButton";

it("link biasa ke alamat yang diberikan, dengan logo sebagai hiasan", () => {
  render(<GoogleSignInButton href="/mulai" />);
  const link = screen.getByRole("link", { name: "Masuk dengan Google" });
  expect(link.getAttribute("href")).toBe("/mulai");
  expect(link.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
});
