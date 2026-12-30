// The daily challenge's temporary settings never reach storage, account
// sync, presets or export: real setters, lifecycle, persistence, sync and
// daily controller together.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const api = vi.hoisted(() => ({
  getSettings: vi.fn(),
  putSettings: vi.fn(),
}));
vi.mock("../../src/ts/accounts/api", () => api);
const session = vi.hoisted(() => ({ callWithIdToken: vi.fn() }));
vi.mock("../../src/ts/accounts/authed-call", () => session);
const legacy = vi.hoisted(() => ({
  saveConfig: vi.fn(async (_config: unknown) => false),
  saveConfigSilently: vi.fn(async () => 0),
  deleteConfig: vi.fn(async () => undefined),
}));
vi.mock("../../src/ts/ape/config", () => legacy);
vi.mock("../../src/ts/multiplayer/feature-flags", async (orig) => ({
  ...(await orig<object>()),
  isFlagEnabled: (flag: string) => flag === "dailyChallenge",
}));
vi.mock("../../src/ts/test/test-logic", () => ({ restart: vi.fn() }));
vi.mock("../../src/ts/test/pace-caret", () => ({}));

import type { Config as ConfigType } from "@monkeytype/schemas/configs";

import { onAccountChange } from "../../src/ts/accounts/settings-sync";
import { setAccountUser } from "../../src/ts/accounts/state";
import * as Presets from "../../src/ts/collections/presets";
import * as Tags from "../../src/ts/collections/tags";
import { loadFromLocalStorage } from "../../src/ts/config/lifecycle";
import { configLS } from "../../src/ts/config/persistence";
import { exportConfigJson } from "../../src/ts/config/persistent";
import { setConfig } from "../../src/ts/config/setters";
import { Config } from "../../src/ts/config/store";
import { getDefaultConfig } from "../../src/ts/constants/default-config";
import * as PresetController from "../../src/ts/controllers/preset-controller";
import {
  __resetDailyController,
  enterDaily,
  isDailyActive,
  leaveDaily,
} from "../../src/ts/daily/controller";
import * as DB from "../../src/ts/db";

const user = {
  uid: "u1",
  displayName: "Sleepy Pug 42",
  emailVerified: true,
  ageOk: true,
  lbListed: false,
  verifiedTypist: false,
  status: "active",
  createdAt: "2026-11-04T00:00:00.000Z",
};

// the player's real settings: all differ from the daily's
const PLAYER: Partial<ConfigType> = {
  mode: "time",
  time: 60,
  language: "english_1k",
  difficulty: "expert",
  stopOnError: "word",
  lazyMode: true,
  britishEnglish: true,
  punctuation: true,
};
const DAILY = {
  mode: "quote",
  language: "english",
  difficulty: "normal",
  stopOnError: "off",
  lazyMode: false,
  britishEnglish: false,
};
const T = Date.UTC(2026, 11, 29, 12);

function stored(): ConfigType {
  return JSON.parse(localStorage.getItem("config") ?? "{}") as ConfigType;
}

function putBodies(): Record<string, unknown>[] {
  return api.putSettings.mock.calls.map(
    (c) => (c[0] as { settings: Record<string, unknown> }).settings,
  );
}

async function settle(): Promise<void> {
  for (let i = 0; i < 200; i++) await Promise.resolve();
}

async function signIn(): Promise<void> {
  setAccountUser(user as never);
  onAccountChange(user.uid);
  await settle();
}

beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubGlobal("__FEATURE_ACCOUNTS__", true);
  __resetDailyController();
  Object.assign(Config, getDefaultConfig(), structuredClone(PLAYER));
  configLS.set(Config);
  // the real lifecycle: loads the saved config, then sync may pull
  await loadFromLocalStorage();
  session.callWithIdToken.mockImplementation(
    async (run: (o: { apiUrl: string; idToken: string }) => Promise<unknown>) =>
      run({ apiUrl: "https://api.example.test", idToken: "id-token" }),
  );
  api.putSettings.mockImplementation(async ({ settings }) => ({
    ok: true,
    settings,
    updatedAt: "2026-12-29T00:00:00.000Z",
  }));
  // the server already has the player's settings: sign-in pulls nothing new
  api.getSettings.mockResolvedValue({
    ok: true,
    settings: { ...PLAYER },
    updatedAt: "2026-12-28T00:00:00.000Z",
  });
});

afterEach(() => {
  leaveDaily();
  onAccountChange(null);
  setAccountUser(null);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("daily challenge: persistent config", () => {
  it("localStorage never holds the daily's settings", () => {
    enterDaily(T, false);
    expect(Config).toMatchObject(DAILY);
    setConfig("fontSize", 2.5);
    expect(isDailyActive()).toBe(true);
    setConfig("punctuation", false);
    expect(stored()).toMatchObject({
      ...PLAYER,
      fontSize: 2.5,
      punctuation: false,
    });
    leaveDaily();
    expect(Config).toMatchObject({
      ...PLAYER,
      fontSize: 2.5,
      punctuation: false,
    });
    expect(stored()).toMatchObject({
      ...PLAYER,
      fontSize: 2.5,
      punctuation: false,
    });
  });

  it("a push triggered during the daily sends the real settings", async () => {
    await signIn();
    enterDaily(T, false);
    setConfig("fontSize", 2.5);
    expect(isDailyActive()).toBe(true);
    await vi.advanceTimersByTimeAsync(2000);
    await settle();
    expect(isDailyActive()).toBe(true);
    expect(putBodies().at(-1)).toMatchObject({ ...PLAYER, fontSize: 2.5 });
    // nothing temporary in the legacy path either
    for (const call of legacy.saveConfig.mock.calls) {
      expect(call[0]).not.toMatchObject({ mode: "quote" });
    }
  });

  it("a pending push firing during the daily sends the real settings", async () => {
    await signIn();
    setConfig("time", 30);
    enterDaily(T, false);
    await vi.advanceTimersByTimeAsync(2000);
    await settle();
    expect(isDailyActive()).toBe(true);
    expect(putBodies()).toHaveLength(1);
    expect(putBodies()[0]).toMatchObject({ ...PLAYER, time: 30 });
  });

  it("a pull during the daily keeps it on and saves no daily values", async () => {
    enterDaily(T, false);
    api.getSettings.mockResolvedValue({
      ok: true,
      settings: { time: 120, difficulty: "master", theme: "nord" },
      updatedAt: "2026-12-29T00:00:00.000Z",
    });
    await signIn();
    // the daily is still on, with its settings live
    expect(isDailyActive()).toBe(true);
    expect(Config).toMatchObject({ ...DAILY, time: 120, theme: "nord" });
    // saved: the player's real settings with the server's on top
    const real = { ...PLAYER, time: 120, difficulty: "master", theme: "nord" };
    expect(stored()).toMatchObject(real);
    // nothing pushed back
    await vi.advanceTimersByTimeAsync(2000);
    await settle();
    expect(api.putSettings).not.toHaveBeenCalled();
    // leaving restores the synced settings
    leaveDaily();
    expect(Config).toMatchObject(real);
    expect(stored()).toMatchObject(real);
  });

  it("a partial preset during the daily builds on the real settings", async () => {
    vi.spyOn(DB, "getSnapshot").mockReturnValue({} as never);
    vi.spyOn(Tags, "clearActiveTags").mockResolvedValue();
    vi.spyOn(Presets.__nonReactive, "getPreset").mockReturnValue({
      _id: "p1",
      name: "big",
      display: "big",
      settingGroups: ["appearance"],
      config: { fontSize: 3 },
    } as never);
    enterDaily(T, false);
    await PresetController.apply("p1");
    expect(isDailyActive()).toBe(false);
    expect(Config).toMatchObject({ ...PLAYER, fontSize: 3 });
    expect(stored()).toMatchObject({ ...PLAYER, fontSize: 3 });
    expect(legacy.saveConfig).toHaveBeenLastCalledWith(
      expect.objectContaining({ ...PLAYER, fontSize: 3 }),
    );
  });

  it("export during the daily gives the real settings", () => {
    enterDaily(T, false);
    setConfig("punctuation", false);
    expect(JSON.parse(exportConfigJson())).toMatchObject({
      ...PLAYER,
      punctuation: false,
    });
    leaveDaily();
    expect(exportConfigJson()).toBe(JSON.stringify(Config));
  });
});
