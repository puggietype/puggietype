import { getAllFunboxes } from "@monkeytype/funbox";
import { render } from "@solidjs/testing-library";
import { describe, expect, it, vi } from "vitest";

// states/test loads keyboard layouts via fetch, not available here
vi.mock("../../../../../src/ts/hooks/useResourceWithPromise", () => ({
  useResourceWithPromise: () => [
    () => undefined,
    { promise: new Promise<void>(() => undefined), reset: () => undefined },
  ],
}));
vi.mock("../../../../../src/ts/test/funbox/list", () => ({
  getActiveFunboxNames: () => [],
}));

import { Funbox } from "../../../../../src/ts/components/pages/settings/custom-setting/Funbox";

describe("Funbox setting", () => {
  it("each button's accessible name starts with its visible name", () => {
    const { container } = render(() => <Funbox />);
    const buttons = [
      ...container.querySelectorAll<HTMLButtonElement>(
        "button[data-balloon-pos]",
      ),
    ];
    expect(buttons.length).toBe(getAllFunboxes().length);
    for (const button of buttons) {
      const visible = button.textContent?.trim() ?? "";
      const label = button.getAttribute("aria-label") ?? "";
      expect(visible).not.toBe("");
      expect(label.startsWith(`${visible}: `), label).toBe(true);
    }
  });

  it("keeps the description in the tooltip", () => {
    const mirror = getAllFunboxes().find((f) => f.name === "mirror");
    const { container } = render(() => <Funbox />);
    const button = [...container.querySelectorAll("button")].find(
      (b) => b.textContent?.trim() === "mirror",
    );
    expect(button).toHaveAttribute(
      "aria-label",
      `mirror: ${mirror?.description}`,
    );
  });
});
