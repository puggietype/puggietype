import { afterEach, describe, expect, it, vi } from "vitest";

// The module resolves flags once at import time from window.location,
// sessionStorage, VITE_FLAGS and import.meta.env.PROD. These tests import it
// fresh so the real startup wiring (not just resolveFlags) is covered.
async function loadWith(opts: {
  prod: boolean;
  search?: string;
  session?: string;
}): Promise<typeof import("../../src/ts/multiplayer/feature-flags")> {
  vi.resetModules();
  vi.stubEnv("PROD", opts.prod);
  vi.stubEnv("DEV", !opts.prod);
  vi.stubEnv("VITE_FLAGS", "");
  sessionStorage.clear();
  if (opts.session !== undefined) {
    sessionStorage.setItem("puggie-flags", opts.session);
  }
  window.history.replaceState(null, "", `/${opts.search ?? ""}`);
  return import("../../src/ts/multiplayer/feature-flags");
}

describe("feature flags at startup (prod vs dev wiring)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    sessionStorage.clear();
    window.history.replaceState(null, "", "/");
  });

  it("prod: ?flags=personalStats does not turn it on", async () => {
    const m = await loadWith({ prod: true, search: "?flags=personalStats" });
    expect(m.isFlagEnabled("personalStats")).toBe(false);
    expect(m.isFlagEnabled("ghostRace")).toBe(true);
  });

  it("prod: an existing puggie-flags session value is ignored", async () => {
    const m = await loadWith({ prod: true, session: "personalStats" });
    expect(m.isFlagEnabled("personalStats")).toBe(false);
  });

  it("prod: a mixed list keeps the others, drops personalStats", async () => {
    const m = await loadWith({
      prod: true,
      search: "?flags=personalStats,ghostRace",
    });
    expect(m.isFlagEnabled("personalStats")).toBe(false);
    expect(m.isFlagEnabled("ghostRace")).toBe(true);
    expect(m.isFlagEnabled("quickChat")).toBe(false);
  });

  it("dev: ?flags=personalStats and the session value still work", async () => {
    expect(
      (
        await loadWith({ prod: false, search: "?flags=personalStats" })
      ).isFlagEnabled("personalStats"),
    ).toBe(true);
    expect(
      (await loadWith({ prod: false, session: "personalStats" })).isFlagEnabled(
        "personalStats",
      ),
    ).toBe(true);
  });
});
