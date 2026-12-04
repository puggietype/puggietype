import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const fake = vi.hoisted(() => ({
  flag: false,
  stats: false,
  inRace: false,
  invalid: false,
}));
const showModal = vi.hoisted(() => vi.fn());
vi.mock("../../../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) =>
    (flag === "resultCards" && fake.flag) ||
    (flag === "personalStats" && fake.stats),
}));
vi.mock("../../../../../src/ts/multiplayer/store", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("../../../../../src/ts/multiplayer/store")
  >()),
  inRace: () => fake.inRace,
  onRaceResults: () => false,
}));
vi.mock("../../../../../src/ts/states/modals", () => ({ showModal }));
vi.mock("../../../../../src/ts/test/test-logic", () => ({
  restart: vi.fn(),
  repeatTest: vi.fn(),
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
  return { getLastResult, setLastResult, isTestInvalid: () => fake.invalid };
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
