import { fireEvent, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const [daily, setDaily] = createSignal(false);
const h = vi.hoisted(() => ({
  setConfig: vi.fn((..._args: unknown[]) => true),
  setQuoteLengthAll: vi.fn(() => true),
  leaveDaily: vi.fn(),
  restarts: 0,
  shown: [] as string[],
}));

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
  leaveDaily: (...args: unknown[]) => {
    h.leaveDaily(...args);
    setDaily(false);
  },
}));
vi.mock("../../../src/ts/config/setters", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  setConfig: (...args: unknown[]) => h.setConfig(...args),
  setQuoteLengthAll: () => h.setQuoteLengthAll(),
}));
vi.mock("../../../src/ts/events/test", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  restartTestEvent: { dispatch: () => h.restarts++ },
}));
vi.mock("../../../src/ts/states/modals", async (importOriginal) => {
  const orig =
    await importOriginal<typeof import("../../../src/ts/states/modals")>();
  return {
    ...orig,
    showModal: (id: Parameters<typeof orig.showModal>[0]) => {
      h.shown.push(id);
      orig.showModal(id);
    },
  };
});

import { MobileTestConfigModal } from "../../../src/ts/components/modals/MobileTestConfigModal";
import { getConfig, setConfigStore } from "../../../src/ts/config/store";
import { hideModal, showModal } from "../../../src/ts/states/modals";

const isActive = (el: HTMLElement): boolean =>
  el.className.includes("[--themable-button-text:var(--bg-color)]");

describe("MobileTestConfigModal during the daily", () => {
  const previous = { mode: getConfig.mode, quoteLength: getConfig.quoteLength };

  beforeEach(() => {
    h.setConfig.mockClear();
    h.setQuoteLengthAll.mockClear();
    h.leaveDaily.mockClear();
    h.restarts = 0;
    h.shown = [];
    setConfigStore("mode", "quote");
    setConfigStore("quoteLength", [1]);
    setDaily(true);
    HTMLDialogElement.prototype.showModal = vi.fn();
    HTMLDialogElement.prototype.show = vi.fn();
    HTMLDialogElement.prototype.close = vi.fn();
    hideModal("MobileTestConfig");
    document.getElementById("MobileTestConfigModal")?.remove();
  });

  afterEach(() => {
    setConfigStore("mode", previous.mode);
    setConfigStore("quoteLength", previous.quoteLength);
    setDaily(false);
  });

  function open(): ReturnType<typeof render> {
    showModal("MobileTestConfig");
    h.shown = [];
    return render(() => <MobileTestConfigModal />);
  }

  it("does not highlight quote, nor a quote length", () => {
    const { getByRole } = open();
    expect(isActive(getByRole("button", { name: "quote", hidden: true }))).toBe(
      false,
    );
    expect(
      isActive(getByRole("button", { name: "medium", hidden: true })),
    ).toBe(false);
    setDaily(false);
    expect(isActive(getByRole("button", { name: "quote", hidden: true }))).toBe(
      true,
    );
    expect(
      isActive(getByRole("button", { name: "medium", hidden: true })),
    ).toBe(true);
  });

  it("tapping quote leaves the daily for regular quotes", () => {
    const { getByRole } = open();
    fireEvent.click(getByRole("button", { name: "quote", hidden: true }));
    // the mode is applied by leaveDaily, after the player's settings
    expect(h.leaveDaily).toHaveBeenCalledWith({ mode: "quote" });
    expect(h.setConfig).not.toHaveBeenCalledWith("mode", "quote");
    expect(h.restarts).toBe(1);
  });

  it("tapping another mode leaves the daily", () => {
    const { getByRole } = open();
    fireEvent.click(getByRole("button", { name: "time", hidden: true }));
    // the mode is applied by leaveDaily, after the player's settings
    expect(h.leaveDaily).toHaveBeenCalledWith({ mode: "time" });
    expect(h.setConfig).not.toHaveBeenCalledWith("mode", "time");
  });

  it("outside the daily, tapping the current mode does nothing", () => {
    setDaily(false);
    const { getByRole } = open();
    fireEvent.click(getByRole("button", { name: "quote", hidden: true }));
    expect(h.leaveDaily).not.toHaveBeenCalled();
    expect(h.setConfig).not.toHaveBeenCalled();
    expect(h.restarts).toBe(0);
  });

  it("a quote length is set as the player's own choice (which leaves)", () => {
    const { getByRole } = open();
    // shift would add to the real lengths; nothing is selected in the daily
    fireEvent.click(getByRole("button", { name: "long", hidden: true }), {
      shiftKey: true,
    });
    expect(h.setConfig).toHaveBeenCalledWith("quoteLength", [2]);
    expect(h.restarts).toBe(1);
    fireEvent.click(getByRole("button", { name: "all", hidden: true }));
    expect(h.setQuoteLengthAll).toHaveBeenCalled();
  });

  it("search opens quote search like desktop", () => {
    const { getByRole } = open();
    fireEvent.click(getByRole("button", { name: "search", hidden: true }));
    expect(h.shown).toEqual(["QuoteSearch"]);
  });
});
