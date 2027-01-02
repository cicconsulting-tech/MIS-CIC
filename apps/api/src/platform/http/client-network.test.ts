import { expect, it } from "vitest";
import { clientNetwork } from "./client-network";

const of = (address?: string) =>
  clientNetwork(new Headers(address ? { "CF-Connecting-IP": address } : {}));

it.each([
  ["203.0.113.7", "203.0.113.7"],
  ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"],
  ["2001:DB8:0001:2:ffff::1", "2001:db8:1:2"],
  ["2001:db8::1", "2001:db8:0:0"],
  ["::1", "0:0:0:0"],
])("%s dihitung sebagai %s", (address, network) => {
  expect(of(address)).toBe(network);
});

it("tanpa alamat tetap punya satu kunci bersama, bukan bebas batas", () => {
  expect(of()).toBe("tanpa-alamat");
});
