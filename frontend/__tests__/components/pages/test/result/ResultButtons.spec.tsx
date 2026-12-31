import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  flag: false,
  stats: false,
  inRace: false,
  invalid: false,
  raceAgain: false,
  dailyActive: false,
  dailyT: null as number | null,
}));
vi.mock("../../../../../src/ts/daily/controller", () => ({
  isDailyActive: () => fake.dailyActive,
}));
vi.mock("../../../../../src/ts/daily/session", () => ({
  lastDailyRun: () => (fake.dailyT === null ? null : { t: fake.dailyT }),
}));
const showModal = vi.hoisted(() => vi.fn());
vi.mock("../../../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) =>
    (flag === "resultCards" && fake.flag) ||
    (flag === "personalStats" && fake.stats) ||
    (flag === "raceAgain" && fake.raceAgain),
}));
vi.mock("../../../../../src/ts/multiplayer/store", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../src/ts/multiplayer/store")
  >()),
  inRace: () => fake.inRace,
  onRaceResults: () => false,
}));
vi.mock("../../../../../src/ts/states/modals", () => ({ showModal }));
const repeatTest = vi.hoisted(() => vi.fn());
vi.mock("../../../../../src/ts/test/test-logic", () => ({
  restart: vi.fn(),
  repeatTest,
}));
vi.mock("../../../../../src/ts/test/screenshot", () => ({
  captureAndCopyToClipboard: vi.fn(),
  captureAndDownload: vi.fn(),
}));
vi.mock("../../../../../src/ts/test/words-history", () => ({
  toggleResultWords: vi.fn(),
}));
// the real module fetches keyboard layouts on import
vi.mock("../../../../../src/ts/states/test", async () => {
  const { createSignal } = await import("solid-js");
  const [getLastResult, setLastResult] = createSignal<unknown>(null);
  return {
    getLastResult,
    setLastResult,
    isTestInvalid: () => fake.invalid,
    getResultVisible: () => true,
  };
});
vi.mock("../../../../../src/ts/components/pages/test/result/replay", () => ({
  toggleReplayDisplay: vi.fn(),
}));

import type { CompletedResult } from "../../../../../src/ts/states/test";

import { ResultButtons } from "../../../../../src/ts/components/pages/test/result/ResultButtons";
import { KIDS_FLOW_KEY } from "../../../../../src/ts/multiplayer/leaderboards";
import { setGlarsesMode } from "../../../../../src/ts/states/glarses-mode";
import { setLastResult } from "../../../../../src/ts/states/test";

function renderButtons(glarses = false): HTMLElement {
  return render(() => <ResultButtons glarses={glarses} />).container;
}

const shareCard = (c: HTMLElement): HTMLElement | null =>
  c.querySelector("#resultCardButton");
const screenshot = (c: HTMLElement): HTMLElement | null =>
  c.querySelector("#saveScreenshotButton");

describe("ResultButtons share card", () => {
  beforeEach(() => {
    fake.flag = true;
    fake.inRace = false;
    fake.invalid = false;
    sessionStorage.removeItem(KIDS_FLOW_KEY);
    setGlarsesMode(false);
    setLastResult({ wpm: 72 } as unknown as CompletedResult);
  });
  afterEach(() => {
    cleanup();
    showModal.mockReset();
    sessionStorage.removeItem(KIDS_FLOW_KEY);
    setGlarsesMode(false);
    setLastResult(null);
  });

  it("flag on: a labelled Share card button that opens the modal, no screenshot button", () => {
    const c = renderButtons();
    const button = shareCard(c);
    expect(button).not.toBeNull();
    expect(button).toHaveTextContent("Share card");
    expect(screenshot(c)).toBeNull();
    // Next test stays first
    expect(c.querySelector("button")).toHaveAttribute(
      "data-ui-element",
      "restartTestButton",
    );
    if (button === null) return;
    fireEvent.click(button);
    expect(showModal).toHaveBeenCalledWith("ResultCard");
  });

  it("flag off: no Share card, today's screenshot button stays", () => {
    fake.flag = false;
    const c = renderButtons();
    expect(shareCard(c)).toBeNull();
    expect(screenshot(c)).not.toBeNull();
  });

  it("kids flow: no Share card", () => {
    sessionStorage.setItem(KIDS_FLOW_KEY, "1");
    expect(shareCard(renderButtons())).toBeNull();
  });

  it("multiplayer result: no Share card", () => {
    fake.inRace = true;
    expect(shareCard(renderButtons())).toBeNull();
  });

  it("Glarses mode: no Share card", () => {
    setGlarsesMode(true);
    expect(shareCard(renderButtons(true))).toBeNull();
  });

  it("no finished result: no Share card", () => {
    setLastResult(null);
    expect(shareCard(renderButtons())).toBeNull();
  });

  it("flag on, no card offered: the screenshot button stays", () => {
    const cases: [string, () => void][] = [
      ["invalid or too short", () => (fake.invalid = true)],
      ["kids flow", () => sessionStorage.setItem(KIDS_FLOW_KEY, "1")],
      ["multiplayer", () => (fake.inRace = true)],
      ["no finished result", () => setLastResult(null)],
    ];
    for (const [name, make] of cases) {
      make();
      const c = renderButtons();
      expect(shareCard(c), name).toBeNull();
      expect(screenshot(c), name).not.toBeNull();
      cleanup();
      fake.invalid = false;
      fake.inRace = false;
      sessionStorage.removeItem(KIDS_FLOW_KEY);
      setLastResult({ wpm: 72 } as unknown as CompletedResult);
    }
  });
});

describe("ResultButtons view stats", () => {
  const viewStats = (c: HTMLElement): HTMLElement | null =>
    c.querySelector('[data-testid="result-view-stats"]');
  beforeEach(() => {
    fake.stats = true;
    sessionStorage.removeItem(KIDS_FLOW_KEY);
  });
  afterEach(() => {
    cleanup();
    fake.stats = false;
    sessionStorage.removeItem(KIDS_FLOW_KEY);
  });

  it("flag on: a labelled router link to /stats", () => {
    const link = viewStats(renderButtons());
    expect(link).not.toBeNull();
    expect(link).toHaveTextContent("view stats");
    expect(link).toHaveAttribute("href", "/stats");
    expect(link).toHaveAttribute("router-link");
  });

  it("flag off: no link", () => {
    fake.stats = false;
    expect(viewStats(renderButtons())).toBeNull();
  });

  it("kids flow: no link", () => {
    sessionStorage.setItem(KIDS_FLOW_KEY, "1");
    expect(viewStats(renderButtons())).toBeNull();
  });
});

describe("ResultButtons race this again (raceAgain flag)", () => {
  const repeat = (c: HTMLElement): HTMLElement | null =>
    c.querySelector('[data-ui-element="restartTestButtonWithSameWordset"]');
  const altR = (init: KeyboardEventInit = {}): KeyboardEvent =>
    new KeyboardEvent("keydown", {
      code: "KeyR",
      key: "®",
      altKey: true,
      bubbles: true,
      cancelable: true,
      ...init,
    });

  beforeEach(() => {
    fake.flag = false;
    fake.raceAgain = true;
    fake.inRace = false;
    setGlarsesMode(false);
  });
  afterEach(() => {
    cleanup();
    repeatTest.mockReset();
    setLastResult(null);
    fake.raceAgain = false;
    fake.dailyActive = false;
    fake.dailyT = null;
  });

  for (const mode of ["quote", "words", "time"]) {
    it(`${mode}: the repeat button reads "Race this again" with the shortcut in its title`, () => {
      setLastResult({ wpm: 72, mode } as unknown as CompletedResult);
      const c = renderButtons();
      const button = repeat(c);
      expect(button).toHaveTextContent("Race this again");
      expect(button).toHaveAccessibleName("Race this again");
      expect(button).toHaveAttribute("title", "Race this again (Alt+R)");
      expect(button).toHaveAttribute("aria-keyshortcuts", "Alt+R");
      expect(
        c.querySelectorAll(
          '[data-ui-element="restartTestButtonWithSameWordset"]',
        ),
      ).toHaveLength(1);
      if (button === null) return;
      fireEvent.click(button);
      expect(repeatTest).toHaveBeenCalledTimes(1);
    });
  }

  for (const mode of ["custom", "zen"]) {
    it(`${mode}: keeps the icon-only "Repeat test" button, Alt+R does nothing`, () => {
      setLastResult({ wpm: 72, mode } as unknown as CompletedResult);
      const c = renderButtons();
      const button = repeat(c);
      expect(button).toHaveAttribute("aria-label", "Repeat test");
      expect(button).not.toHaveAttribute("title");
      expect(button?.textContent).toBe("");
      document.body.dispatchEvent(altR());
      expect(repeatTest).not.toHaveBeenCalled();
    });
  }

  for (const how of ["daily active", "daily result"]) {
    it(`${how}: exactly the old icon-only Repeat test, no Alt+R`, () => {
      if (how === "daily active") fake.dailyActive = true;
      else fake.dailyT = 5;
      setLastResult({
        wpm: 72,
        mode: "quote",
        timestamp: 5,
      } as unknown as CompletedResult);
      const c = renderButtons();
      const button = repeat(c);
      expect(button).toHaveAttribute("aria-label", "Repeat test");
      expect(button).not.toHaveAttribute("aria-keyshortcuts");
      expect(button).not.toHaveAttribute("title");
      expect(button?.textContent).toBe("");
      // the pre-feature layout classes
      expect(button?.parentElement?.className).toContain(
        "grid grid-flow-col justify-center gap-4 max-sm:grid-flow-row max-sm:grid-cols-2",
      );
      expect(
        c.querySelector('[data-ui-element="restartTestButton"]')?.className,
      ).toContain("max-sm:col-span-2");
      expect(button?.className).not.toMatch(/col-span/);
      document.body.dispatchEvent(altR());
      expect(repeatTest).not.toHaveBeenCalled();
    });
  }

  it("an older daily run doesn't affect a later solo result", () => {
    fake.dailyT = 4;
    setLastResult({
      wpm: 72,
      mode: "quote",
      timestamp: 5,
    } as unknown as CompletedResult);
    expect(repeat(renderButtons())).toHaveTextContent("Race this again");
  });

  it("flag off: the result buttons are exactly as before", () => {
    fake.raceAgain = false;
    setLastResult({ wpm: 72, mode: "quote" } as unknown as CompletedResult);
    const c = renderButtons();
    const button = repeat(c);
    expect(button).toHaveAttribute("aria-label", "Repeat test");
    expect(button).not.toHaveAttribute("aria-keyshortcuts");
    expect(button?.textContent).toBe("");
    document.body.dispatchEvent(altR());
    expect(repeatTest).not.toHaveBeenCalled();
  });

  it("phones: Race this again gets a full row, the icons share rows evenly", () => {
    const span = (c: HTMLElement, sel: string): string | undefined =>
      c.querySelector(sel)?.className.match(/max-sm:col-span-\d/)?.[0];
    const icons = [
      "#practiseWordsButton",
      "#showWordHistoryButton",
      "#watchReplayButton",
    ];
    setLastResult({ wpm: 72, mode: "quote" } as unknown as CompletedResult);
    let c = renderButtons();
    expect(
      span(c, '[data-ui-element="restartTestButtonWithSameWordset"]'),
    ).toBe("max-sm:col-span-6");
    for (const sel of icons) expect(span(c, sel)).toBe("max-sm:col-span-2");
    // label never wraps inside the button (desktop squeezed it to 2 lines)
    expect(
      c
        .querySelector(
          '[data-ui-element="restartTestButtonWithSameWordset"] span',
        )
        ?.classList.contains("whitespace-nowrap"),
    ).toBe(true);
    cleanup();
    // glarses: Practice words is the only icon left
    c = renderButtons(true);
    expect(span(c, "#practiseWordsButton")).toBe("max-sm:col-span-6");
    cleanup();
    // not offered: the old 2-col grid, icon buttons one column each
    setLastResult({ wpm: 72, mode: "zen" } as unknown as CompletedResult);
    c = renderButtons();
    for (const sel of [
      '[data-ui-element="restartTestButtonWithSameWordset"]',
      ...icons,
    ]) {
      expect(span(c, sel)).toBeUndefined();
    }
    expect(span(c, '[data-ui-element="restartTestButton"]')).toBe(
      "max-sm:col-span-2",
    );
  });

  it("in a race: stays Repeat test", () => {
    fake.inRace = true;
    setLastResult({ wpm: 72, mode: "time" } as unknown as CompletedResult);
    const button = repeat(renderButtons());
    expect(button).toHaveAttribute("aria-label", "Repeat test");
  });

  it("Alt+R works from body and from a focused result button", () => {
    setLastResult({ wpm: 72, mode: "words" } as unknown as CompletedResult);
    const c = renderButtons();
    const ev = altR();
    document.body.dispatchEvent(ev);
    expect(repeatTest).toHaveBeenCalledTimes(1);
    expect(ev.defaultPrevented).toBe(true);
    const next = c.querySelector<HTMLElement>(
      '[data-ui-element="restartTestButton"]',
    );
    next?.focus();
    next?.dispatchEvent(altR());
    expect(repeatTest).toHaveBeenCalledTimes(2);
  });

  // popup/modal open: covered by shouldHandleRaceAgainKey (jsdom has no layout)
  it("Alt+R is ignored with other modifiers and in a text field", () => {
    setLastResult({ wpm: 72, mode: "words" } as unknown as CompletedResult);
    renderButtons();
    document.body.dispatchEvent(altR({ ctrlKey: true }));
    document.body.dispatchEvent(altR({ metaKey: true }));
    document.body.dispatchEvent(altR({ altKey: false, key: "r" }));
    const input = document.createElement("input");
    document.body.append(input);
    input.focus();
    input.dispatchEvent(altR());
    input.remove();
    expect(repeatTest).not.toHaveBeenCalled();
  });
});
