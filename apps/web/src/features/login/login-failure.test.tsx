import { screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { openApp } from "../../../test/render-app";

it.each(["/app/masuk", "/portal/masuk"])(
  "%s: identitas yang bertabrakan diarahkan ke Admin, tanpa menyebut ada akun lain",
  async (path) => {
    openApp(`${path}?gagal=perlu-diperiksa`, {
      "GET /auth/options": () => Response.json({ data: { google: true, localUsers: [] } }),
    });
    const message = (await screen.findByRole("alert")).textContent;
    expect(message).toMatch(/perlu diperiksa.*Hubungi .*Admin/);
    expect(message).not.toMatch(/akun lain|email|terdaftar|tertaut/i);
  },
);
