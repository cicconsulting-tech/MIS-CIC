import { afterEach, describe, expect, it, vi } from "vitest";

const { render } = vi.hoisted(() => ({ render: vi.fn() }));
vi.mock("react-dom/client", () => ({ createRoot: () => ({ render }) }));

afterEach(() => {
  render.mockClear();
  vi.unstubAllEnvs();
  document.getElementById("root")?.remove();
});

describe("entry landing khusus preview", () => {
  it.each([
    {
      mode: "development-preview",
      dev: false,
      hostname: "dev.coreisecconsulting.my.id",
      demo: true,
    },
    { mode: "development-preview", dev: false, hostname: "coreisecconsulting.my.id", demo: false },
    { mode: "development-preview", dev: false, hostname: "localhost", demo: false },
    {
      mode: "development-preview",
      dev: false,
      hostname: "dev.coreisecconsulting.my.id.example.test",
      demo: false,
    },
    { mode: "production", dev: false, hostname: "dev.coreisecconsulting.my.id", demo: false },
    { mode: "directory-mock", dev: false, hostname: "localhost", demo: false },
    { mode: "directory-mock", dev: true, hostname: "localhost", demo: true },
  ])("mode $mode / $hostname / dev=$dev", async ({ mode, dev, hostname, demo }) => {
    vi.resetModules();
    vi.stubEnv("MODE", mode);
    vi.stubEnv("DEV", dev);
    vi.stubGlobal("location", { hostname });
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);

    await import("./landing");
    await vi.waitFor(() => expect(render).toHaveBeenCalledOnce());
    const { directorySource, preview } = render.mock.lastCall?.[0].props.children.props ?? {};
    expect(preview).toBeUndefined();
    if (demo) {
      expect(directorySource.notice).toMatch(/^Data Demo/);
      const directory = await directorySource.load(new AbortController().signal);
      expect(directory.people).toHaveLength(4);
      expect(directory.note).toMatch(/^Data Demo/);
    } else {
      expect(directorySource.notice).toBeUndefined();
      const { loadPublicDirectory } = await import("@/features/landing/directory-api");
      expect(directorySource.load).toBe(loadPublicDirectory);
    }
    expect(fetch).not.toHaveBeenCalled();
  });
});
