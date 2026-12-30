import { createMemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { TURNSTILE_SETTINGS } from "@/lib/turnstile-settings";
import { keepDocumentPolicy } from "./document-policy";

function open(path: string) {
  const router = createMemoryRouter([{ path: "*", element: null }], { initialEntries: [path] });
  const root = document.createElement("div");
  const reload = vi.fn();
  keepDocumentPolicy(router, root, reload);
  return { router, root, reload };
}

it("berpindah di dalam batas yang sama tidak memuat ulang", async () => {
  const { router, root, reload } = open("/app/member");
  await router.navigate("/app/status");
  await router.navigate("/app/member?status=active", { replace: true });
  expect(reload).not.toHaveBeenCalled();
  expect(root.hidden).toBe(false);
});

it.each([
  ["masuk", "/app/member", TURNSTILE_SETTINGS],
  ["keluar", TURNSTILE_SETTINGS, "/app/status"],
])("%s pengaturan memuat ulang, dan layarnya disembunyikan dulu", async (_, from, to) => {
  for (const replace of [false, true]) {
    const { router, root, reload } = open(from);
    await router.navigate(to, { replace });
    expect(root.hidden).toBe(true);
    expect(reload).toHaveBeenCalled();
  }
});
