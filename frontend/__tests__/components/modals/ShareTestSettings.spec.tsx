import { fireEvent, render } from "@solidjs/testing-library";
import { decompressFromURI } from "lz-ts";
import { createRoot, createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const [daily, setDaily] = createSignal(false);

// a resource deep in the import graph fetches static json; no network here
vi.mock("../../../src/ts/hooks/useResourceWithPromise", () => ({
  useResourceWithPromise: () => [
    () => undefined,
    { promise: new Promise<void>(() => undefined), reset: () => undefined },
  ],
}));
vi.mock("../../../src/ts/daily/controller", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isDailyActive: () => daily(),
}));

import {
  createShareConfig,
  getShareMode2,
  ShareTestSettings,
} from "../../../src/ts/components/modals/ShareTestSettings";
import { setPersistentConfigOverlay } from "../../../src/ts/config/persistent";
import {
  Config,
  getConfig,
  setConfigStore,
} from "../../../src/ts/config/store";
import { hideModal, showModal } from "../../../src/ts/states/modals";
import {
  setCurrentQuote,
  setSelectedQuoteId,
} from "../../../src/ts/states/test";

type Cfg = typeof Config;
// the player's real settings behind the daily's temporary ones
let real: Partial<Cfg> = {};
const DAILY_QUOTE = { id: 777 } as never;

function setLive<K extends keyof Cfg>(key: K, value: Cfg[K]): void {
  Config[key] = value;
  setConfigStore(key, value);
}

describe("ShareTestSettings during the daily", () => {
  const saved = structuredClone({ ...Config });

  beforeEach(() => {
    // live = the daily's settings
    setLive("mode", "quote");
    setLive("language", "english");
    setLive("difficulty", "normal");
    setLive("funbox", []);
    setLive("quoteLength", [1]);
    setLive("time", 60);
    real = {
      mode: "time",
      language: "spanish",
      difficulty: "master",
      funbox: ["mirror"],
    };
    setDaily(true);
    setPersistentConfigOverlay(() => (daily() ? real : undefined));
    setCurrentQuote(DAILY_QUOTE);
  });

  afterEach(() => {
    setPersistentConfigOverlay(undefined);
    setDaily(false);
    setCurrentQuote(null);
    for (const key of Object.keys(saved) as (keyof Cfg)[]) {
      setLive(key, saved[key] as never);
    }
  });

  it("shares the player's real settings, not the daily's", () => {
    createRoot((dispose) => {
      const config = createShareConfig();
      expect(getConfig.language).toBe("english");
      expect(config().mode).toBe("time");
      expect(config().language).toBe("spanish");
      expect(config().difficulty).toBe("master");
      expect(config().funbox).toEqual(["mirror"]);
      setDaily(false);
      expect(config().mode).toBe("quote");
      expect(config().language).toBe("english");
      dispose();
    });
  });

  it("mode2 uses the real mode, never the daily quote", () => {
    expect(getShareMode2({ ...Config, ...real })).toBe("60");
    // real mode quote, random lengths: the player's quote is unknown
    real = { mode: "quote", quoteLength: [2] };
    expect(getShareMode2({ ...Config, ...real })).toBeNull();
    // a searched quote is the player's own
    setSelectedQuoteId(42);
    real = { mode: "quote", quoteLength: [-2] };
    expect(getShareMode2({ ...Config, ...real })).toBe("42");
    // outside the daily the current quote is the player's
    setDaily(false);
    expect(getShareMode2(Config)).toBe("777");
  });

  it("the share url holds the real settings", () => {
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.show = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    hideModal("ShareTestSettings");
    showModal("ShareTestSettings");
    const { container } = render(() => <ShareTestSettings />);
    const root = container.ownerDocument;
    for (const name of ["Mode", "Mode2", "Language", "Difficulty", "Funbox"]) {
      const label = [...root.querySelectorAll("label")].find(
        (l) => l.textContent?.startsWith(name) ?? false,
      );
      const box = label?.querySelector("input");
      if (!box) throw new Error(`no ${name} checkbox`);
      fireEvent.click(box);
    }
    // the test harness stubs querySelector
    const ta = root.getElementsByTagName("textarea")[0];
    const url = ta?.value ?? "";
    expect(url).toContain("?testSettings=");
    const shared = JSON.parse(
      decompressFromURI(url.split("?testSettings=")[1] ?? "") ?? "null",
    ) as unknown[];
    expect(shared[0]).toBe("time");
    expect(shared[1]).toBe("60");
    expect(shared[5]).toBe("spanish");
    expect(shared[6]).toBe("master");
    expect(shared[7]).toEqual(["mirror"]);
  });
});
