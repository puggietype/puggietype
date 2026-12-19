import { cleanup, fireEvent, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const setCharacter = vi.hoisted(() => vi.fn<(c: string) => void>());
vi.mock("../../../src/ts/multiplayer/race", () => ({ setCharacter }));
vi.mock(
  "../../../src/ts/components/pages/test/character-frames",
  async (orig) => ({
    ...(await orig<
      typeof import("../../../src/ts/components/pages/test/character-frames")
    >()),
    loadCharacterSvg: async () => "<svg></svg>",
  }),
);

const { CharacterPicker } =
  await import("../../../src/ts/multiplayer/components/CharacterPicker");
const { CHARACTERS } =
  await import("../../../src/ts/components/pages/test/character-frames");

describe("CharacterPicker", () => {
  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      () =>
        ({
          matches: false,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
        }) as unknown as MediaQueryList,
    );
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    setCharacter.mockReset();
  });

  /** matchMedia that matches the narrow query only below `width` */
  const stubWidth = (width: number): string[] => {
    const queries: string[] = [];
    vi.stubGlobal("matchMedia", (query: string) => {
      queries.push(query);
      const max = Number(/max-width: ([\d.]+)px/.exec(query)?.[1]);
      return {
        matches: width <= max,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
      } as unknown as MediaQueryList;
    });
    return queries;
  };

  it.each([
    { width: 320, cols: 4 },
    { width: 390, cols: 4 },
    { width: 311, cols: 2 },
  ])(
    "$width px: 4×2 grid (2×4 only below 312px), arrows follow it",
    ({ width, cols }) => {
      const queries = stubWidth(width);
      const { getByTestId } = render(() => (
        <CharacterPicker selected={CHARACTERS[0]} locked={false} />
      ));
      expect(queries).toEqual(["(max-width: 311.98px)"]);
      expect(getByTestId("mp-character-picker")).toHaveClass(
        "grid-cols-4",
        "max-[312px]:grid-cols-2",
      );
      fireEvent.keyDown(getByTestId(`mp-character-${CHARACTERS[0]}`), {
        key: "ArrowDown",
      });
      expect(setCharacter).toHaveBeenCalledWith(CHARACTERS[cols]);
    },
  );

  it("tiles shrink so 4 fit a 320px phone", () => {
    const { getByTestId } = render(() => (
      <CharacterPicker selected="puggie" locked={false} />
    ));
    expect(getByTestId("mp-character-huskie")).toHaveClass(
      "size-22",
      "max-[481px]:size-16",
      "max-[344px]:size-14",
    );
  });

  it("marks the selected dog by ring, scale and a decorative check", () => {
    const { getByTestId, getAllByTestId } = render(() => (
      <CharacterPicker selected="corgie" locked={false} />
    ));
    const card = getByTestId("mp-character-card");
    expect(card.style.getPropertyValue("--dog-pick")).not.toBe("");
    const selected = getByTestId("mp-character-corgie");
    expect(selected).toHaveAttribute("aria-checked", "true");
    expect(selected).toHaveClass(
      "border-2",
      "border-(--dog-pick)",
      "scale-105",
    );
    expect(selected).not.toHaveClass("border-main");
    // hovering the selected dog keeps its ring
    expect(selected.className).not.toMatch(/hover:border-/);
    const checks = getAllByTestId("mp-character-check");
    expect(checks).toHaveLength(1);
    const check = checks[0] as HTMLElement;
    expect(selected).toContainElement(check);
    expect(check).toHaveAttribute("aria-hidden", "true");
    expect(check).toHaveClass("bg-(--dog-pick)", "text-bg");
    expect(check.querySelector("i.fas.fa-check")).not.toBeNull();
    for (const c of CHARACTERS.filter((x) => x !== "corgie")) {
      const other = getByTestId(`mp-character-${c}`);
      expect(other).toHaveAttribute("aria-checked", "false");
      expect(other).toHaveClass("border-transparent", "hover:border-sub");
      expect(other).not.toHaveClass("scale-105");
    }
  });

  it("locked: other dogs dim, the selected ring and check stay", () => {
    const { getByTestId } = render(() => (
      <CharacterPicker selected="puggie" locked={true} />
    ));
    const selected = getByTestId("mp-character-puggie");
    expect(selected).toHaveClass("border-(--dog-pick)", "scale-105");
    expect(selected).not.toHaveClass("opacity-40", "hover:border-transparent");
    expect(selected).toContainElement(getByTestId("mp-character-check"));
    const other = getByTestId("mp-character-huskie");
    expect(other).toHaveClass("opacity-40", "hover:border-transparent");
    expect(other).toHaveAttribute("aria-disabled", "true");
  });

  it("every dog renders in full colour", () => {
    const { getByTestId } = render(() => (
      <CharacterPicker selected="puggie" locked={false} />
    ));
    for (const c of CHARACTERS) {
      const art = getByTestId(`mp-character-${c}`).querySelector(
        "[data-character]",
      );
      expect(art).toHaveClass("dog-color");
    }
  });
});
