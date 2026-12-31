import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { createSignal } from "solid-js";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type Mock,
} from "vitest";

import type { AccessoryId } from "../../../src/ts/accessories/seasons";

const { AccessoryPicker } =
  await import("../../../src/ts/multiplayer/components/AccessoryPicker");

const ORDER = [
  "none",
  "beanie",
  "top-hat",
  "party-hat",
  "earmuffs",
  "snowflake-bow",
] as const;

describe("AccessoryPicker", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(2026, 11, 20, 12) });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  const setup = (
    props: {
      selected?: AccessoryId;
      locked?: boolean;
      compact?: boolean;
      seasonName?: string;
    } = {},
  ): ReturnType<typeof render> & {
    onSelect: Mock<(id: AccessoryId) => void>;
  } => {
    const onSelect = vi.fn<(id: AccessoryId) => void>();
    const utils = render(() => (
      <AccessoryPicker
        selected={props.selected ?? "none"}
        onSelect={onSelect}
        locked={props.locked}
        compact={props.compact}
        seasonName={props.seasonName}
      />
    ));
    return { ...utils, onSelect };
  };

  it("renders none + every in-season item as a labelled radio group", () => {
    const { getByRole, getAllByRole, getByTestId } = setup({
      seasonName: "Winter",
    });
    const group = getByRole("radiogroup", { name: "winter accessory" });
    expect(group).toHaveClass("grid-cols-3");
    const radios = getAllByRole("radio");
    expect(radios.map((r) => r.dataset["testid"])).toEqual(
      ORDER.map((id) => `accessory-option-${id}`),
    );
    expect(radios.map((r) => r.textContent)).toEqual([
      "none",
      "beanie",
      "top hat",
      "party hat",
      "earmuffs",
      "snowflake bow",
    ]);
    // every tile, none included, shows a same-size icon chip
    expect(
      getByTestId("accessory-option-top-hat").querySelector(
        'svg[data-accessory="top-hat"]',
      ),
    ).not.toBeNull();
    expect(
      getByTestId("accessory-option-none").querySelector(
        'svg[data-accessory="none"]',
      ),
    ).not.toBeNull();
  });

  it("marks the selection (aria-checked, roving tabindex, ring, check)", () => {
    const { getByTestId, getAllByTestId, getByText } = setup({
      selected: "top-hat",
    });
    const topHat = getByTestId("accessory-option-top-hat");
    expect(topHat).toHaveAttribute("aria-checked", "true");
    expect(topHat).toHaveAttribute("tabindex", "0");
    expect(topHat).toHaveClass("border-(--dog-pick)");
    expect(getByTestId("accessory-option-none")).toHaveAttribute(
      "tabindex",
      "-1",
    );
    expect(getAllByTestId("accessory-check")).toHaveLength(1);
    expect(getByText("wearing").textContent).toBe("wearing top hat");
  });

  it("click picks; clicking the current one does nothing", () => {
    const { getByTestId, onSelect } = setup({ selected: "beanie" });
    fireEvent.click(getByTestId("accessory-option-earmuffs"));
    expect(onSelect).toHaveBeenCalledWith("earmuffs");
    fireEvent.click(getByTestId("accessory-option-beanie"));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["none", "ArrowRight", "beanie"],
    ["top-hat", "ArrowRight", "none"],
    ["none", "ArrowLeft", "top-hat"],
    ["beanie", "ArrowDown", "earmuffs"],
    ["earmuffs", "ArrowDown", "beanie"],
    ["none", "ArrowUp", "party-hat"],
    ["earmuffs", "Home", "none"],
    ["beanie", "End", "snowflake-bow"],
  ] as const)("3×2 arrows: %s %s -> %s", (from, key, to) => {
    const { getByTestId, onSelect } = setup({ selected: from });
    fireEvent.keyDown(getByTestId(`accessory-option-${from}`), { key });
    expect(onSelect).toHaveBeenCalledWith(to);
    expect(document.activeElement).toBe(getByTestId(`accessory-option-${to}`));
  });

  it("Space/Enter pick the focused item; other keys are ignored", () => {
    const { getByTestId, onSelect } = setup();
    fireEvent.keyDown(getByTestId("accessory-option-top-hat"), { key: " " });
    expect(onSelect).toHaveBeenLastCalledWith("top-hat");
    fireEvent.keyDown(getByTestId("accessory-option-beanie"), {
      key: "Enter",
    });
    expect(onSelect).toHaveBeenLastCalledWith("beanie");
    fireEvent.keyDown(getByTestId("accessory-option-beanie"), { key: "a" });
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("follows the selected prop", () => {
    const [sel, setSel] = createSignal<AccessoryId>("none");
    const { getByTestId } = render(() => (
      <AccessoryPicker selected={sel()} onSelect={setSel} />
    ));
    fireEvent.click(getByTestId("accessory-option-party-hat"));
    expect(getByTestId("accessory-option-party-hat")).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(getByTestId("accessory-option-none")).toHaveAttribute(
      "aria-checked",
      "false",
    );
  });

  it("locked: no picks by click or keys, focus still moves, says why", () => {
    const { getByTestId, getByRole, getByText, onSelect } = setup({
      selected: "beanie",
      locked: true,
    });
    expect(getByRole("radiogroup")).toHaveAttribute("aria-disabled", "true");
    expect(getByText("un-ready to change accessory")).toBeInTheDocument();
    expect(getByTestId("accessory-option-top-hat")).toHaveClass(
      "opacity-40",
      "cursor-not-allowed",
    );
    fireEvent.click(getByTestId("accessory-option-top-hat"));
    fireEvent.keyDown(getByTestId("accessory-option-beanie"), {
      key: "ArrowRight",
    });
    fireEvent.keyDown(getByTestId("accessory-option-top-hat"), { key: " " });
    expect(onSelect).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(
      getByTestId("accessory-option-top-hat"),
    );
  });

  it("compact: heading visually hidden, still names the group", () => {
    const { getByRole, queryByText } = setup({
      compact: true,
      seasonName: "Winter",
    });
    expect(getByRole("radiogroup", { name: "winter accessory" })).toBeTruthy();
    expect(queryByText("wearing")?.closest("[aria-live]")).toHaveClass(
      "sr-only",
    );
    expect(queryByText("wearing")?.closest("[aria-live]")).toHaveAttribute(
      "aria-live",
      "polite",
    );
    expect(queryByText("winter accessory")?.parentElement).toHaveClass(
      "sr-only",
    );
  });

  it("no season: just none (and a generic name)", () => {
    vi.setSystemTime(new Date(2026, 6, 1, 12));
    const { getAllByRole, getByRole } = setup();
    expect(getAllByRole("radio")).toHaveLength(1);
    expect(
      getByRole("radiogroup", { name: "seasonal accessory" }),
    ).toBeTruthy();
  });

  it("wraps at 320px: shrinkable tiles, labels break, no fixed widths", () => {
    const { getByTestId } = setup();
    expect(getByTestId("accessory-picker")).toHaveClass("w-full", "min-w-0");
    const tile = getByTestId("accessory-option-snowflake-bow");
    expect(tile).toHaveClass("min-w-0");
    expect(tile.className).not.toMatch(/(^|\s)(w|size)-\d/);
    expect(tile.querySelector(".break-words")?.textContent).toBe(
      "snowflake bow",
    );
  });
});
