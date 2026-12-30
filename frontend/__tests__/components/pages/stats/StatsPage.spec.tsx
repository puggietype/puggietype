import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { showSimpleModal } from "../../../../src/ts/states/simple-modal";

type SimpleModalOptions = Parameters<typeof showSimpleModal>[0];

const modal = vi.hoisted(() => ({
  last: undefined as SimpleModalOptions | undefined,
}));
vi.mock("../../../../src/ts/states/simple-modal", () => ({
  showSimpleModal: (options: SimpleModalOptions) => (modal.last = options),
}));
// the start button pulls in the test state, which loads the keyboard layout
vi.mock("../../../../src/ts/utils/json-data", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLayout: vi.fn(async () => ({ keys: {} })),
}));
// canvas charts don't run in jsdom; the wrapper and table are what we test
vi.mock("../../../../src/ts/components/common/ChartJs", () => ({
  ChartJs: () => <canvas data-testid="chart-canvas" />,
}));

// flag on, not kids, so the keep stats switch works
vi.mock("../../../../src/ts/stats/enabled", () => ({
  statsEnabled: () => true,
}));

import { StatsPage } from "../../../../src/ts/components/pages/stats/StatsPage";
import { PROGRESS_STORAGE_KEY } from "../../../../src/ts/progress/saved";
import { statsCopy } from "../../../../src/ts/stats/copy";
import {
  isStatsOptIn,
  setStatsOptIn,
  STATS_OPT_IN_KEY,
} from "../../../../src/ts/stats/opt-in";
import {
  addResult,
  emptyStats,
  STATS_STORAGE_KEY,
  StatsResult,
  StatsStore,
} from "../../../../src/ts/stats/store";

const DAY = 86_400_000;

function seeded(count: number): StatsStore {
  let store = emptyStats();
  const start = Date.now() - count * DAY;
  for (let i = 0; i < count; i++) {
    const result: StatsResult = {
      t: start + i * DAY,
      mode: i % 2 === 0 ? "time" : "words",
      mode2: i % 2 === 0 ? "30" : "25",
      lang: "english",
      punc: false,
      num: false,
      wpm: 50 + i,
      raw: 55 + i,
      acc: 95,
      con: 80,
      dur: 30,
    };
    store = addResult(store, result, { e: [40, 4], t: [40, 1] });
  }
  return store;
}

const byTestId = (c: HTMLElement, id: string): HTMLElement | null =>
  c.querySelector(`[data-testid="${id}"]`);

describe("StatsPage", () => {
  beforeEach(() => {
    localStorage.removeItem(STATS_STORAGE_KEY);
    localStorage.removeItem(PROGRESS_STORAGE_KEY);
    setStatsOptIn(true);
    modal.last = undefined;
  });
  afterEach(() => {
    cleanup();
    localStorage.removeItem(STATS_STORAGE_KEY);
    localStorage.removeItem(PROGRESS_STORAGE_KEY);
    localStorage.removeItem(STATS_OPT_IN_KEY);
  });

  it("on + no data: empty state with a start button, no sections", () => {
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-off-empty")).toBeNull();
    expect(byTestId(container, "stats-off-notice")).toBeNull();
    expect(container.querySelector("h1")).toHaveTextContent("your stats");
    expect(byTestId(container, "stats-empty")).toHaveTextContent(
      statsCopy.empty,
    );
    expect(byTestId(container, "stats-recent")).toBeNull();
    expect(byTestId(container, "stats-reset")).toBeNull();
  });

  it("seeded: every section shows", () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(25)));
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-empty")).toBeNull();
    expect(
      container.querySelectorAll('[data-testid="stats-tile"]'),
    ).toHaveLength(6);
    for (const id of [
      "stats-speed",
      "stats-accuracy",
      "stats-bests",
      "stats-streak",
      "stats-weak-keys",
      "stats-recent",
      "stats-reset",
    ]) {
      expect(byTestId(container, id), id).not.toBeNull();
    }
    expect(
      container.querySelectorAll('[data-testid="stats-recent-row"]'),
    ).toHaveLength(10);
    expect(byTestId(container, "stats-weak-keys")).toHaveTextContent("e");
  });

  it("streak tile: hint sets it apart from the daily streak above", () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(3)));
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-daily")).not.toBeNull();
    expect(byTestId(container, "stats-tile-hint")).toHaveTextContent(
      statsCopy.streak.currentHint,
    );
  });

  it("charts: labelled image, toggles to a real table and back", () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(25)));
    const { container } = render(() => <StatsPage />);
    const chart = byTestId(container, "stats-speed-chart");
    expect(chart).toHaveAttribute("role", "img");
    expect(chart?.getAttribute("aria-label")).toMatch(/\d/);

    const toggle = byTestId(container, "stats-speed-toggle") as HTMLElement;
    // the label swaps; no aria-pressed on top of it (A11Y-TOGGLE01)
    expect(toggle).not.toHaveAttribute("aria-pressed");
    expect(toggle).toHaveTextContent("show as table");
    fireEvent.click(toggle);
    expect(toggle).not.toHaveAttribute("aria-pressed");
    expect(toggle).toHaveTextContent("show as chart");
    expect(byTestId(container, "stats-speed-chart")).toBeNull();
    const table = byTestId(container, "stats-speed-table");
    expect(table?.querySelector("caption")).not.toBeNull();
    expect(table?.querySelectorAll("th[scope=col]").length).toBeGreaterThan(0);
    expect(table?.querySelectorAll("tbody tr").length).toBeGreaterThan(0);

    fireEvent.click(toggle);
    expect(byTestId(container, "stats-speed-chart")).not.toBeNull();
  });

  it("reset: exact copy, clears the key, shows the empty state", async () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(3)));
    const { container } = render(() => <StatsPage />);
    fireEvent.click(byTestId(container, "stats-reset") as HTMLElement);
    const options = modal.last;
    expect(options?.text).toBe(
      "Delete your stats saved on this device? This removes your test history, bests, daily challenge bests, weak keys, streak, level and badges. It can't be undone. Your keep stats on this device choice stays as it is.",
    );

    const result = await options?.execFn({});
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(result?.status).toBe("success");
    if (result?.status === "success") {
      expect(result.message).toBe(statsCopy.reset.done);
      result.afterHide?.();
    }

    expect(byTestId(container, "stats-empty")).not.toBeNull();
    expect(document.activeElement).toBe(container.querySelector("h1"));
    // the keep stats choice stays
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");
    expect(isStatsOptIn()).toBe(true);
  });

  it("switch: labelled group with an off/on pair (aria-pressed)", () => {
    const { container, getByRole } = render(() => <StatsPage />);
    const group = getByRole("group", { name: "keep stats on this device" });
    const on = byTestId(container, "stats-opt-in-on") as HTMLElement;
    const off = byTestId(container, "stats-opt-in-off") as HTMLElement;
    expect(group).toContainElement(on);
    expect(on).toHaveAttribute("aria-pressed", "true");
    expect(off).toHaveAttribute("aria-pressed", "false");

    fireEvent.click(off);
    expect(off).toHaveAttribute("aria-pressed", "true");
    expect(on).toHaveAttribute("aria-pressed", "false");
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("false");
    expect(byTestId(container, "stats-off-empty")).not.toBeNull();

    fireEvent.click(on);
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");
    expect(byTestId(container, "stats-empty")).not.toBeNull();
  });

  it("off + no data: explains the switch, no charts or start state", () => {
    setStatsOptIn(false);
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-off-empty")).toHaveTextContent(
      statsCopy.optIn.offEmpty,
    );
    expect(byTestId(container, "stats-opt-in")).not.toBeNull();
    for (const id of [
      "stats-empty",
      "stats-off-notice",
      "stats-speed",
      "stats-tile",
      "stats-reset",
    ]) {
      expect(byTestId(container, id), id).toBeNull();
    }
  });

  it("off + saved data: shows the stats with a notice", () => {
    setStatsOptIn(false);
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(5)));
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-off-notice")).toHaveTextContent(
      statsCopy.optIn.offNotice,
    );
    expect(byTestId(container, "stats-off-empty")).toBeNull();
    expect(byTestId(container, "stats-speed")).not.toBeNull();
    expect(byTestId(container, "stats-reset")).not.toBeNull();
    // no daily card, so the streak tile needs no hint
    expect(byTestId(container, "stats-daily")).toBeNull();
    expect(byTestId(container, "stats-tile-hint")).toBeNull();
    fireEvent.click(byTestId(container, "stats-opt-in-on") as HTMLElement);
    expect(byTestId(container, "stats-off-notice")).toBeNull();
  });

  it("progress: level, labelled bar, badges with earned/locked text", () => {
    const raw = JSON.stringify(seeded(6));
    localStorage.setItem(STATS_STORAGE_KEY, raw);
    const { container } = render(() => <StatsPage />);
    const section = byTestId(container, "stats-progress") as HTMLElement;
    expect(section).not.toBeNull();
    expect(section.querySelector("h2")).toHaveClass("text-text");
    // 6 tests: level 3 (at 5), 1 of 4 tests to level 4 (at 9)
    expect(byTestId(section, "stats-progress-level")).toHaveTextContent(
      "level 3",
    );
    expect(byTestId(section, "stats-progress-tests")).toHaveTextContent(
      "6 tests finished",
    );
    const bar = byTestId(section, "stats-progress-bar") as HTMLElement;
    expect(bar).toHaveAttribute("role", "progressbar");
    expect(bar).toHaveAttribute("aria-label", "progress to level 4");
    expect(bar).toHaveAttribute("aria-valuenow", "1");
    expect(bar).toHaveAttribute("aria-valuemax", "4");
    expect(bar).toHaveAttribute("aria-valuetext", "1 of 4 tests to level 4");
    const badges = byTestId(container, "stats-badges-section") as HTMLElement;
    const first = byTestId(badges, "stats-badge-first-paw");
    expect(first).toHaveAttribute("data-earned", "true");
    expect(first).toHaveTextContent("earned");
    // 6 days in a row: three in a row, not a week
    expect(byTestId(badges, "stats-badge-three-in-a-row")).toHaveAttribute(
      "data-earned",
      "true",
    );
    // far-off locked badges sit behind "show all"
    expect(byTestId(badges, "stats-badge-flying-paws")).toBeNull();
    const toggle = byTestId(badges, "stats-badges-toggle") as HTMLElement;
    expect(toggle.tagName).toBe("BUTTON");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveAttribute("aria-controls", "stats-badges");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(byTestId(badges, "stats-badge-flying-paws")).not.toBeNull();
    const locked = byTestId(badges, "stats-badge-paw-parade");
    expect(locked).toHaveAttribute("data-earned", "false");
    expect(locked).toHaveTextContent("locked");
    expect(locked).toHaveTextContent("finish 200 tests");
    // icons: text colour (locked dimmed), never main or sub
    for (const icon of badges.querySelectorAll(
      "[data-testid=stats-badge-icon]",
    )) {
      expect(icon.className).toMatch(/\btext-text(\/70)?\b/);
      expect(icon.className).not.toMatch(/text-(main|sub)\b/);
    }
    // two columns on phones
    expect(byTestId(badges, "stats-badges")).toHaveClass("grid-cols-2");
    // viewing works it out from history but writes nothing
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBeNull();
  });

  it("viewing with stale progress leaves it as is", () => {
    const raw = JSON.stringify(seeded(6));
    const stale = JSON.stringify({
      v: 1,
      tests: 99,
      badges: {},
      last: { t: 1, wpm: 1 },
    });
    localStorage.setItem(STATS_STORAGE_KEY, raw);
    localStorage.setItem(PROGRESS_STORAGE_KEY, stale);
    const { container } = render(() => <StatsPage />);
    // shown from history, the stale record ignored and not removed
    expect(byTestId(container, "stats-progress-tests")).toHaveTextContent(
      "6 tests finished",
    );
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBe(raw);
    expect(localStorage.getItem(PROGRESS_STORAGE_KEY)).toBe(stale);
  });

  it("progress: level card under the tiles, badges further down", () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(6)));
    const { container } = render(() => <StatsPage />);
    const order = [
      container.querySelector("[data-testid=stats-tile]"),
      byTestId(container, "stats-progress"),
      byTestId(container, "stats-badges-section"),
      byTestId(container, "stats-recent"),
    ];
    for (let i = 1; i < order.length; i++) {
      expect(order[i - 1]).not.toBeNull();
      expect(
        (order[i - 1] as Node).compareDocumentPosition(order[i] as Node) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("saved stats this build can't read: a notice to reset, no empty state", () => {
    const bad = JSON.stringify({ ...emptyStats(), v: 2 });
    localStorage.setItem(STATS_STORAGE_KEY, bad);
    const { container } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-unreadable")).not.toBeNull();
    expect(byTestId(container, "stats-empty")).toBeNull();
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBe(bad);
  });

  it("progress: every /stats section heading uses text-text", () => {
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(3)));
    const { container } = render(() => <StatsPage />);
    const h2s = [...container.querySelectorAll("h2")];
    expect(h2s.length).toBeGreaterThan(5);
    for (const h of h2s) {
      expect(h, h.textContent ?? "").toHaveClass("text-text");
      expect(h).not.toHaveClass("text-sub");
    }
  });

  it("progress: hidden when off or with no data", () => {
    const { container, unmount } = render(() => <StatsPage />);
    expect(byTestId(container, "stats-progress")).toBeNull();
    unmount();
    setStatsOptIn(false);
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(5)));
    const off = render(() => <StatsPage />);
    expect(byTestId(off.container, "stats-progress")).toBeNull();
  });

  it("progress: turning keep stats on saves the backfill", () => {
    setStatsOptIn(false);
    localStorage.setItem(STATS_STORAGE_KEY, JSON.stringify(seeded(5)));
    const { container } = render(() => <StatsPage />);
    fireEvent.click(byTestId(container, "stats-opt-in-on") as HTMLElement);
    const saved = JSON.parse(
      localStorage.getItem(STATS_STORAGE_KEY) ?? "null",
    ) as StatsStore;
    expect(saved.results).toHaveLength(5);
    expect(Object.keys(saved)).not.toContain("progress");
    const progress = JSON.parse(
      localStorage.getItem(PROGRESS_STORAGE_KEY) ?? "null",
    ) as { tests: number; badges: Record<string, number> };
    expect(progress.tests).toBe(5);
    expect(progress.badges).toHaveProperty("first-paw");
  });
});
