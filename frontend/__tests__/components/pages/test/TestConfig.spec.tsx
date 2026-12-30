import { fireEvent, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { describe, it, expect, vi, beforeEach } from "vitest";

const [resultVisible, setResultVisible] = createSignal(false);
const [daily, setDaily] = createSignal(false);
const leaveDaily = vi.hoisted(() => vi.fn());

vi.mock("../../../../src/ts/daily/controller", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isDailyActive: () => daily(),
  isDailyAvailable: () => true,
  leaveDaily,
}));

vi.mock("../../../../src/ts/states/test", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  getResultVisible: () => resultVisible(),
  getFocus: () => false,
}));

// a resource deep in the import graph fetches static json; no network here
vi.mock("../../../../src/ts/hooks/useResourceWithPromise", () => ({
  useResourceWithPromise: () => [
    () => undefined,
    { promise: new Promise<void>(() => undefined), reset: () => undefined },
  ],
}));

import {
  mobilePillClass,
  TestConfig,
} from "../../../../src/ts/components/pages/test/TestConfig";
import { getConfig, setConfigStore } from "../../../../src/ts/config/store";
import { getTheme, setTheme } from "../../../../src/ts/states/theme";

describe("TestConfig mobile test settings pill", () => {
  beforeEach(() => setResultVisible(false));

  function pill(): HTMLElement {
    const { getByTestId } = render(() => <TestConfig />);
    return getByTestId("mobile-test-settings");
  }

  it("shows on the test page", () => {
    const el = pill();
    expect(el.classList.contains("opacity-0")).toBe(false);
    expect(el.classList.contains("pointer-events-none")).toBe(false);
    expect(el.getAttribute("tabindex")).toBeNull();
    expect(el.getAttribute("aria-hidden")).toBeNull();
  });

  it("hides like the desktop bar while the result is showing", () => {
    const el = pill();
    setResultVisible(true);
    expect(el.classList.contains("opacity-0")).toBe(true);
    expect(el.classList.contains("pointer-events-none")).toBe(true);
    expect(el.getAttribute("tabindex")).toBe("-1");
    expect(el.getAttribute("aria-hidden")).toBe("true");
    setResultVisible(false);
    expect(el.classList.contains("opacity-0")).toBe(false);
  });
});

describe("TestConfig quote mode", () => {
  it("search quotes button has an accessible name", () => {
    const previous = getConfig.mode;
    setConfigStore("mode", "quote");
    try {
      const { getByRole } = render(() => <TestConfig />);
      expect(getByRole("button", { name: "search quotes" })).toBeTruthy();
    } finally {
      setConfigStore("mode", previous);
    }
  });
});

describe("mobilePillClass", () => {
  beforeEach(() => setResultVisible(false));

  it("mutes an inactive pill", () => {
    expect(mobilePillClass().split(" ")).toContain("text-sub");
    expect(mobilePillClass(false).split(" ")).toContain("text-sub");
  });

  it("gives an active pill the on-main pill text color", () => {
    const cls = mobilePillClass(true).split(" ");
    expect(cls).not.toContain("text-sub");
    expect(cls).toContain("[--themable-button-text:var(--pill-on-main-text)]");
  });
});

describe("TestConfig during the daily", () => {
  beforeEach(() => {
    setResultVisible(false);
    setDaily(false);
  });

  it("the active mobile daily pill does not force text-sub", () => {
    const { getByTestId } = render(() => <TestConfig />);
    const pill = getByTestId("mobile-daily-toggle");
    expect(pill.classList.contains("text-sub")).toBe(true);
    setDaily(true);
    expect(pill.getAttribute("aria-pressed")).toBe("true");
    expect(pill.classList.contains("text-sub")).toBe(false);
    // overrides Button's active text-bg (tailwind-merge drops Button's)
    expect(
      pill.classList.contains(
        "[--themable-button-text:var(--pill-on-main-text)]",
      ),
    ).toBe(true);
    expect(
      pill.classList.contains("[--themable-button-text:var(--bg-color)]"),
    ).toBe(false);
    // the test settings pill keeps its muted look
    expect(
      getByTestId("mobile-test-settings").classList.contains("text-sub"),
    ).toBe(true);
  });

  it("sets the pill text from selfPillText: bg on default themes, text on serika", () => {
    const previous = getTheme();
    try {
      const { getByTestId } = render(() => <TestConfig />);
      const wrap = (): HTMLElement =>
        getByTestId("mobile-daily-toggle").parentElement as HTMLElement;
      setTheme({
        ...previous,
        bg: "#111111",
        main: "#ffffff",
        text: "#888888",
      });
      expect(wrap().style.getPropertyValue("--pill-on-main-text")).toBe(
        "var(--bg-color)",
      );
      // serika: bg #e1e1e3 on main #e2b714 is 1.46:1, text #323437 reads
      setTheme({
        ...previous,
        bg: "#e1e1e3",
        main: "#e2b714",
        text: "#323437",
      });
      expect(wrap().style.getPropertyValue("--pill-on-main-text")).toBe(
        "var(--text-color)",
      );
    } finally {
      setTheme(previous);
    }
  });

  it("hides the quote length selector while the daily is on", () => {
    const previous = getConfig.mode;
    setConfigStore("mode", "quote");
    try {
      const { getByTestId } = render(() => <TestConfig />);
      const mode2 = getByTestId("test-config-mode2");
      // Solid sets inert as a property (jsdom does not reflect it)
      const inert = (): boolean => mode2.inert || mode2.hasAttribute("inert");
      expect(inert()).toBe(false);
      expect(mode2.getAttribute("aria-hidden")).toBeNull();
      setDaily(true);
      expect(inert()).toBe(true);
      expect(mode2.getAttribute("aria-hidden")).toBe("true");
      expect(
        mode2.parentElement?.classList.contains("pointer-events-none"),
      ).toBe(true);
      setDaily(false);
      expect(inert()).toBe(false);
    } finally {
      setConfigStore("mode", previous);
    }
  });
});

describe("TestConfig mode buttons during the daily", () => {
  it("a mode pick leaves the daily with that mode (N1)", () => {
    const previous = getConfig.mode;
    setConfigStore("mode", "quote");
    setDaily(true);
    try {
      const { getAllByRole } = render(() => <TestConfig />);
      const time = getAllByRole("button", { hidden: true }).find(
        (b) => b.textContent?.trim() === "time",
      );
      expect(time).toBeDefined();
      fireEvent.click(time as HTMLElement);
      // leaveDaily applies the mode after the player's settings
      expect(leaveDaily).toHaveBeenCalledWith({ mode: "time" });
      expect(getConfig.mode).toBe("quote");
    } finally {
      setDaily(false);
      setConfigStore("mode", previous);
      leaveDaily.mockClear();
    }
  });
});
