import { render } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

// states/test loads keyboard layouts via fetch, not available here
vi.mock("../../../../src/ts/hooks/useResourceWithPromise", () => ({
  useResourceWithPromise: () => [
    () => undefined,
    { promise: new Promise<void>(() => undefined), reset: () => undefined },
  ],
}));
vi.mock("../../../../src/ts/collections/custom-themes", () => ({
  useCustomThemesLiveQuery: () => () => [],
}));

import { ThemeIndicator } from "../../../../src/ts/components/layout/footer/ThemeIndicator";
import { setThemeIndicator } from "../../../../src/ts/states/core";

describe("ThemeIndicator", () => {
  it("accessible name starts with the visible theme name", () => {
    setThemeIndicator({ text: "dino", isFavorite: false });
    const { container } = render(() => <ThemeIndicator />);
    const button = container.querySelector("button");
    expect(button?.textContent?.trim()).toBe("dino");
    expect(button).toHaveAttribute(
      "aria-label",
      "dino. Shift-click to toggle custom theme",
    );
    expect(button).toHaveAttribute("data-balloon-pos", "left");
  });
});
