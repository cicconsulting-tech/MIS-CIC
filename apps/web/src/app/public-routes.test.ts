import { expect, it } from "vitest";

const files = import.meta.glob<string>(["/public/_redirects", "/public/_headers"], {
  query: "?raw",
  import: "default",
  eager: true,
});
const linesOf = (name: string) => (files[`/public/${name}`] ?? "").split(/\r?\n/);

// CSP mengikuti alamat saat dokumennya dimuat. Bila tautan lama berpindah di dalam aplikasi, CSP
// lamanya tetap berlaku dan Turnstile terblokir, jadi pindahnya harus lewat server (TD-28).
it("tautan pendaftaran lama dipindah server ke halaman yang mengizinkan Turnstile", () => {
  const redirects = linesOf("_redirects");
  const app = redirects.indexOf("/portal/* /app 200");
  for (const old of ["/portal/daftar", "/portal/daftar/"]) {
    const rule = redirects.indexOf(`${old} /portal/masuk?lanjut=daftar 302`);
    expect(rule).toBeGreaterThanOrEqual(0);
    expect(rule).toBeLessThan(app);
  }

  const headers = linesOf("_headers");
  const withTurnstile = headers.flatMap((line, index) =>
    line.includes("https://challenges.cloudflare.com")
      ? [headers.slice(0, index).findLast((earlier) => earlier.startsWith("/"))]
      : [],
  );
  expect(withTurnstile).toEqual(["/portal/masuk", "/app/member/pendaftaran"]);
});

// Alamat foto hanya boleh dimuat di dashboard. Halaman depan dan portal Member tetap tertutup.
it("Cloudinary hanya diizinkan di /app, selain di pengaturan pendaftaran", () => {
  const headers = linesOf("_headers");
  const withCloudinary = headers.flatMap((line, index) =>
    line.includes("cloudinary.com") && line.includes("Content-Security-Policy")
      ? [[headers.slice(0, index).findLast((earlier) => earlier.startsWith("/")), line.trim()]]
      : [],
  );
  expect(withCloudinary.map(([path]) => path)).toEqual(["/app", "/app/*"]);
  for (const [, policy] of withCloudinary) {
    expect(policy).toContain("img-src 'self' data: https://res.cloudinary.com;");
    expect(policy).toContain("connect-src 'self' https://api.cloudinary.com;");
    expect(policy).not.toContain("script-src");
  }
});
