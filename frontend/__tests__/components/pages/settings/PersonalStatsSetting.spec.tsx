import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { showSimpleModal } from "../../../../src/ts/states/simple-modal";

type SimpleModalOptions = Parameters<typeof showSimpleModal>[0];

const gate = vi.hoisted(() => ({ on: true }));
const modal = vi.hoisted(() => ({
  last: undefined as SimpleModalOptions | undefined,
}));

vi.mock("../../../../src/ts/stats/enabled", () => ({
  statsEnabled: () => gate.on,
}));
vi.mock("../../../../src/ts/states/simple-modal", () => ({
  showSimpleModal: (options: SimpleModalOptions) => (modal.last = options),
}));
vi.mock("../../../../src/ts/utils/json-data", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../../../src/ts/utils/json-data")>();
  return {
    ...actual,
    getLayout: async (): Promise<Record<string, never>> => ({}),
  };
});
vi.mock("../../../../src/ts/utils/file-storage", () => ({
  default: {
    track: (): number => 0,
    hasFile: async (): Promise<boolean> => false,
    deleteFile: async (): Promise<void> => undefined,
  },
}));

import { SettingsPage } from "../../../../src/ts/components/pages/settings/SettingsPage";
import { setSettingsSearch } from "../../../../src/ts/states/settings-search";
import {
  setStatsOptIn,
  STATS_OPT_IN_KEY,
} from "../../../../src/ts/stats/opt-in";
import { STATS_STORAGE_KEY } from "../../../../src/ts/stats/store";

const setting = (c: HTMLElement): HTMLElement | null =>
  c.querySelector('[data-setting-key="personalStats"]');

describe("Settings: personal stats", () => {
  beforeEach(() => {
    gate.on = true;
    setStatsOptIn(false);
    localStorage.clear();
    modal.last = undefined;
  });
  afterEach(() => {
    cleanup();
    setSettingsSearch("");
    localStorage.clear();
  });

  it("hidden unless statsEnabled() (flag on, not kids)", () => {
    gate.on = false;
    const { container } = render(() => <SettingsPage />);
    expect(setting(container)).toBeNull();
  });

  it("off by default; off/on writes the choice; reset keeps it", async () => {
    const { container } = render(() => <SettingsPage />);
    const el = setting(container) as HTMLElement;
    expect(el).toHaveTextContent("personal stats");
    expect(el).toHaveTextContent(
      "Keep your finished solo tests on this device for the Stats page. Saved on your device only; turn it off to stop saving new tests.",
    );
    expect(el.textContent).not.toMatch(/private|anonymous|secure/i);
    const on = el.querySelector('[data-testid="stats-opt-in-on"]');
    const off = el.querySelector('[data-testid="stats-opt-in-off"]');
    expect(off).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBeNull();

    fireEvent.click(on as HTMLElement);
    expect(on).toHaveAttribute("aria-pressed", "true");
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");

    localStorage.setItem(STATS_STORAGE_KEY, "{}");
    fireEvent.click(
      el.querySelector('[data-testid="settings-stats-reset"]') as HTMLElement,
    );
    expect(modal.last?.text).toContain("choice stays as it is");
    await modal.last?.execFn({});
    expect(localStorage.getItem(STATS_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem(STATS_OPT_IN_KEY)).toBe("true");
  });
});
