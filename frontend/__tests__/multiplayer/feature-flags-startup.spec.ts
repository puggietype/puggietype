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

  it("prod, no override: personalStats is on by default with the rest", async () => {
    const m = await loadWith({ prod: true });
    expect(m.isFlagEnabled("personalStats")).toBe(true);
    expect(m.isFlagEnabled("ghostRace")).toBe(true);
    expect(m.isFlagEnabled("resultCards")).toBe(true);
  });

  it("prod: ?flags=none and a list without it turn it off", async () => {
    expect(
      (await loadWith({ prod: true, search: "?flags=none" })).isFlagEnabled(
        "personalStats",
      ),
    ).toBe(false);
    const m = await loadWith({ prod: true, search: "?flags=ghostRace" });
    expect(m.isFlagEnabled("personalStats")).toBe(false);
    expect(m.isFlagEnabled("ghostRace")).toBe(true);
  });

  it("prod: naming it keeps it on (the URL lock only guards default-off flags)", async () => {
    const m = await loadWith({
      prod: true,
      search: "?flags=personalStats,ghostRace",
    });
    expect(m.isFlagEnabled("personalStats")).toBe(true);
    expect(m.isFlagEnabled("ghostRace")).toBe(true);
    expect(m.isFlagEnabled("quickChat")).toBe(false);
  });

  it("prod: a session-persisted list without it keeps it off for the tab", async () => {
    const m = await loadWith({ prod: true, session: "ghostRace" });
    expect(m.isFlagEnabled("personalStats")).toBe(false);
  });

  it("dev: same default-on behaviour", async () => {
    expect(
      (await loadWith({ prod: false })).isFlagEnabled("personalStats"),
    ).toBe(true);
    expect(
      (await loadWith({ prod: false, search: "?flags=none" })).isFlagEnabled(
        "personalStats",
      ),
    ).toBe(false);
  });
});
