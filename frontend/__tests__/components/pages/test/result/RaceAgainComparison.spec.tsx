import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, describe, expect, it } from "vitest";

import { RaceAgainComparison } from "../../../../../src/ts/components/pages/test/result/RaceAgainComparison";

function renderPanel(
  previous: { wpm: number; acc: number },
  current: { wpm: number; acc: number },
): HTMLElement {
  return render(() => (
    <RaceAgainComparison
      comparison={{
        previous: { ...previous, timestamp: 1 },
        current: { ...current, timestamp: 2 },
      }}
    />
  )).container;
}

const q = (c: HTMLElement, id: string): HTMLElement | null =>
  c.querySelector(`[data-testid="${id}"]`);

describe("RaceAgainComparison", () => {
  afterEach(cleanup);

  it("a muted heading that isn't the button's label", () => {
    const c = renderPanel({ wpm: 134, acc: 97 }, { wpm: 151, acc: 100 });
    const h2 = c.querySelector("h2");
    expect(h2).toHaveTextContent("vs your last try on this text");
    expect(h2?.className).toContain("text-sub");
    expect(h2?.className).not.toContain("font-semibold");
    expect(q(c, "race-again-result")).toHaveAccessibleName(
      "vs your last try on this text",
    );
  });

  it("last try, this try and the up change in one status region", () => {
    const c = renderPanel({ wpm: 134, acc: 97 }, { wpm: 151, acc: 100 });
    const status = c.querySelector('[role="status"]');
    expect(status).not.toBeNull();
    expect(c.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(q(c, "race-again-previous")).toHaveTextContent(
      /^last try134 wpm · 97% accuracy$/,
    );
    expect(q(c, "race-again-current")).toHaveTextContent(
      /^this try151 wpm · 100% accuracy$/,
    );
    const chips = c.querySelectorAll("[data-dir]");
    expect(chips).toHaveLength(2);
    expect(chips[0]).toHaveAttribute("data-dir", "up");
    expect(chips[0]?.className).toContain("text-main");
    // sr text, the arrow and the visible text are hidden from screen readers
    const sr = [...c.querySelectorAll(".sr-only")].map((e) => e.textContent);
    expect(sr).toContain("speed up 17 wpm");
    expect(sr).toContain("accuracy up 3 points");
    for (const chip of chips) {
      const hidden = chip.querySelectorAll('[aria-hidden="true"]');
      expect(hidden).toHaveLength(2);
    }
    expect(chips[0]?.querySelector('[aria-hidden="true"]')).toHaveTextContent(
      "↑",
    );
    expect(chips[1]).toHaveTextContent("+3 pts acc");
  });

  it("phones stack speed over accuracy; the dot is desktop-only and hidden", () => {
    const c = renderPanel({ wpm: 126, acc: 96 }, { wpm: 130, acc: 97 });
    const line = q(c, "race-again-previous")?.querySelector(".flex-col");
    expect(line?.className).toContain("sm:flex-row");
    const parts = [...(line?.children ?? [])];
    expect(parts.map((p) => p.textContent)).toEqual([
      "126 wpm",
      "·",
      "96% accuracy",
    ]);
    expect(parts[1]).toHaveAttribute("aria-hidden", "true");
    expect(parts[1]?.className).toContain("max-sm:hidden");
  });

  it("change group sits on the right on desktop", () => {
    const c = renderPanel({ wpm: 134, acc: 97 }, { wpm: 151, acc: 100 });
    expect(q(c, "race-again-delta")?.className).toContain("sm:ml-auto");
  });

  it("down is neutral (not red), same is muted", () => {
    const c = renderPanel({ wpm: 134, acc: 97 }, { wpm: 130, acc: 97 });
    const [speed, acc] = [...c.querySelectorAll("[data-dir]")];
    expect(speed).toHaveAttribute("data-dir", "down");
    expect(speed?.className).toContain("text-text");
    expect(speed?.className).not.toMatch(/error/);
    expect(speed).toHaveTextContent("↓\u22124 wpm");
    expect(acc).toHaveAttribute("data-dir", "same");
    expect(acc).toHaveTextContent("=same acc");
    expect(acc?.className).toContain("text-sub");
  });
});
