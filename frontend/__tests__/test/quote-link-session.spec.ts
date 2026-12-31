// A ?quote= link applies for the current visit only: real url-handler,
// setters, persistence, daily controller and states. Nothing it applies ever
// reaches localStorage, directly or through a later save.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../../src/ts/ape/config", () => ({
  saveConfig: vi.fn(async () => false),
  saveConfigSilently: vi.fn(async () => 0),
  deleteConfig: vi.fn(async () => undefined),
}));
vi.mock("../../src/ts/multiplayer/feature-flags", async (orig) => ({
  ...(await orig<object>()),
  isFlagEnabled: (flag: string) =>
    flag === "raceAgain" || flag === "dailyChallenge",
}));
vi.mock("../../src/ts/test/test-logic", () => ({ restart: vi.fn() }));
vi.mock("../../src/ts/test/pace-caret", () => ({}));

import type { Config as ConfigType } from "@monkeytype/schemas/configs";

import {
  applyConfig,
  loadFromLocalStorage,
} from "../../src/ts/config/lifecycle";
import { configLS } from "../../src/ts/config/persistence";
import { setConfig } from "../../src/ts/config/setters";
import { Config } from "../../src/ts/config/store";
import { getDefaultConfig } from "../../src/ts/constants/default-config";
import QuotesController from "../../src/ts/controllers/quotes-controller";
import { loadQuoteFromUrl } from "../../src/ts/controllers/url-handler";
import {
  __resetDailyController,
  enterDaily,
  leaveDaily,
} from "../../src/ts/daily/controller";
import {
  getLinkedQuoteId,
  getSelectedQuoteId,
  setSelectedQuoteId,
} from "../../src/ts/states/test";
import * as TestLogic from "../../src/ts/test/test-logic";
import { __resetQuoteLinkSession } from "../../src/ts/test/quote-link-session";

// the player's saved settings: not quote mode, not a specific quote
const PLAYER: Partial<ConfigType> = {
  mode: "time",
  time: 60,
  quoteLength: [0, 1],
  punctuation: true,
  numbers: true,
  language: "english",
};
const LINKED = 5;
const SAVED_ID = 7;

function stored(): ConfigType {
  return JSON.parse(localStorage.getItem("config") ?? "{}") as ConfigType;
}

function storageDump(): Record<string, string | null> {
  const out: Record<string, string | null> = {};
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i) as string;
    out[key] = localStorage.getItem(key);
  }
  return out;
}

async function openLink(id = LINKED): Promise<void> {
  history.replaceState(null, "", `/?quote=${id}`);
  await loadQuoteFromUrl();
}

beforeEach(async () => {
  vi.spyOn(QuotesController, "getQuotes").mockResolvedValue({} as never);
  vi.spyOn(QuotesController, "getQuoteById").mockImplementation((id: number) =>
    id === LINKED || id === 9 ? ({ id } as never) : undefined,
  );
  __resetDailyController();
  __resetQuoteLinkSession();
  // the storage wrapper caches: start from 1 (the fallback), not stored
  setSelectedQuoteId(1);
  localStorage.clear();
  Object.assign(Config, getDefaultConfig(), structuredClone(PLAYER));
  configLS.set(Config);
  await loadFromLocalStorage();
});

afterEach(() => {
  leaveDaily();
  __resetQuoteLinkSession();
  history.replaceState(null, "", "/");
  vi.restoreAllMocks();
  vi.clearAllMocks();
  localStorage.clear();
});

describe("?quote= link: this visit only", () => {
  it("opens the linked quote without touching localStorage", async () => {
    setSelectedQuoteId(SAVED_ID);
    const before = storageDump();
    await openLink();
    expect(getSelectedQuoteId()).toBe(LINKED);
    expect(Config.mode).toBe("quote");
    expect(Config.quoteLength).toEqual([-2]);
    expect(TestLogic.restart).toHaveBeenCalledWith({ nosave: true });
    expect(storageDump()).toEqual(before);
  });

  it("no saved selectedQuoteId: the link doesn't create one", async () => {
    expect(localStorage.getItem("selectedQuoteId")).toBeNull();
    await openLink();
    // later saves (another setting, a restart's lazy mode) don't either
    setConfig("fontSize", 2.5);
    setConfig("lazyMode", true);
    expect(getSelectedQuoteId()).toBe(LINKED);
    expect(localStorage.getItem("selectedQuoteId")).toBeNull();
  });

  it("later saves write the player's real settings, not the link's", async () => {
    setSelectedQuoteId(SAVED_ID);
    await openLink();
    setConfig("fontSize", 2.5);
    setConfig("lazyMode", true);
    expect(stored()).toMatchObject({
      ...PLAYER,
      fontSize: 2.5,
      lazyMode: true,
    });
    expect(localStorage.getItem("selectedQuoteId")).toBe(String(SAVED_ID));
    // still playing the linked quote this visit
    expect(Config.mode).toBe("quote");
    expect(getSelectedQuoteId()).toBe(LINKED);
  });

  it("after a reload the saved settings apply", async () => {
    setSelectedQuoteId(SAVED_ID);
    await openLink();
    setConfig("fontSize", 2.5);
    // reload: fresh modules read storage
    vi.resetModules();
    const states = await import("../../src/ts/states/test");
    expect(states.getSelectedQuoteId()).toBe(SAVED_ID);
    expect(states.getLinkedQuoteId()).toBeUndefined();
    const { configLS: freshLS } =
      await import("../../src/ts/config/persistence");
    expect(freshLS.get()).toMatchObject({ ...PLAYER, fontSize: 2.5 });
  });

  it("restarts and Race this again keep the linked quote", async () => {
    setSelectedQuoteId(SAVED_ID);
    await openLink();
    setConfig("lazyMode", true); // e.g. a restart's lazy mode check
    expect(getSelectedQuoteId()).toBe(LINKED);
    expect(Config.quoteLength).toEqual([-2]);
    expect(localStorage.getItem("selectedQuoteId")).toBe(String(SAVED_ID));
  });

  it("quote search still saves the player's pick and ends the link", async () => {
    setSelectedQuoteId(SAVED_ID);
    await openLink();
    // QuoteSearchModal.applyQuote
    setSelectedQuoteId(9);
    setConfig("quoteLength", [-2]);
    expect(getLinkedQuoteId()).toBeUndefined();
    expect(getSelectedQuoteId()).toBe(9);
    expect(localStorage.getItem("selectedQuoteId")).toBe("9");
    expect(stored().quoteLength).toEqual([-2]);
    expect(stored().mode).toBe("quote");
  });

  it("a mode the player picks is saved as theirs", async () => {
    await openLink();
    setConfig("mode", "words");
    setConfig("fontSize", 2.5);
    expect(stored().mode).toBe("words");
    expect(stored().quoteLength).toEqual(PLAYER.quoteLength);
  });

  it("entering the daily, then leaving it, saves the real settings", async () => {
    setSelectedQuoteId(SAVED_ID);
    await openLink();
    enterDaily(Date.UTC(2026, 11, 29, 12), false);
    leaveDaily();
    expect(Config).toMatchObject(PLAYER);
    expect(stored()).toMatchObject(PLAYER);
    expect(getSelectedQuoteId()).toBe(SAVED_ID);
  });

  it("a preset or import replaces the link's settings", async () => {
    await openLink();
    await applyConfig({ ...getDefaultConfig(), mode: "words" });
    expect(getLinkedQuoteId()).toBeUndefined();
    setConfig("fontSize", 2.5);
    expect(stored().mode).toBe("words");
  });
});
