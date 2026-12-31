import { cleanup, render, within } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "../../../src/ts/multiplayer/protocol";

vi.mock("../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: () => false,
}));
vi.mock(
  "../../../src/ts/components/pages/test/character-frames",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    loadCharacterSvg: vi.fn(async () => ""),
    prefetchCharacters: vi.fn(),
  }),
);

const Store = await import("../../../src/ts/multiplayer/store");
const { RaceProgressBars } =
  await import("../../../src/ts/multiplayer/components/RaceProgressBars");
const { PLAYER_COLORS } = await import("../../../src/ts/multiplayer/protocol");

const player = (i: number): RoomState["players"][number] => ({
  id: i === 0 ? "me" : `p${i}`,
  name: i === 0 ? "MightyWiggles42" : `Pug${i}`,
  isBot: false,
  color: PLAYER_COLORS[i] ?? "opp1",
  ready: false,
  inLobby: false,
  connected: true,
  character: "puggie",
  progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
  finished: false,
});

const room = (n: number): RoomState => ({
  code: "ABCD2345",
  hostId: "me",
  phase: "racing",
  settings: {
    mode: "words",
    mode2: 25,
    punctuation: false,
    numbers: false,
    language: "english",
  },
  settingsVersion: 1,
  open: false,
  quickMatch: false,
  players: Array.from({ length: n }, (_, i) => player(i)),
});

const row = (root: ParentNode, id: string): HTMLElement => {
  const el = root.querySelector<HTMLElement>(
    `[data-testid='mp-progress-row'][data-player-id='${id}']`,
  );
  if (el === null) throw new Error(`no row for ${id}`);
  return el;
};

describe("RaceProgressBars compact view (over 8 players)", () => {
  beforeEach(() => {
    Store.setMyId("me");
    Store.setRace({
      startAt: 0,
      words: Array.from({ length: 25 }, () => "pug"),
      settings: room(16).settings,
    });
    // everyone ahead of me except p15: I'm 15th of 16
    Store.setOpponentProgress(
      Array.from({ length: 15 }, (_, i) => ({
        id: `p${i + 1}`,
        wordIndex: i === 14 ? 0 : 10 + i,
        charIndex: 0,
        testMs: 2000,
        wpm: 60,
        finished: false,
      })),
    );
  });
  afterEach(() => cleanup());

  it("your row: a you pill instead of rank, swatch and visible (you)", () => {
    Store.setRoom(room(16));
    const { container } = render(() => <RaceProgressBars />);
    const mine = row(container, "me");
    expect(within(mine).getByTestId("mp-progress-you")).toHaveTextContent(
      "you",
    );
    expect(within(mine).getByTestId("mp-progress-you")).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(within(mine).queryByTestId("mp-progress-rank")).toBeNull();
    expect(within(mine).getByTestId("mp-progress-swatch")).toHaveClass(
      "hidden",
    );
    // still announced as yours
    expect(within(mine).getByText("(you)")).toHaveClass("sr-only");
    expect(mine).toHaveTextContent("MightyWiggles42");
    // other rows keep rank + swatch, no pill
    const other = row(container, "p15");
    expect(within(other).getByTestId("mp-progress-rank")).toHaveTextContent(
      "#16",
    );
    expect(within(other).getByTestId("mp-progress-swatch")).not.toHaveClass(
      "hidden",
    );
    expect(within(other).queryByTestId("mp-progress-you")).toBeNull();
  });

  it("caption: full line, plus a short one-line form for phones", () => {
    Store.setRoom(room(16));
    const { getByTestId } = render(() => <RaceProgressBars />);
    const summary = getByTestId("mp-progress-summary");
    const [full, short] = summary.querySelectorAll("span");
    expect(full).toHaveTextContent("your place #15 of 16 · showing nearest 8");
    expect(full).toHaveClass("max-[601px]:hidden");
    expect(short).toHaveTextContent("you're #15 of 16 · nearest 8");
    expect(short).toHaveClass("hidden", "max-[601px]:inline");
    expect(summary).toHaveClass("truncate");
  });

  it("phones: compact rows get the tighter spacing", () => {
    Store.setRoom(room(16));
    const { getByTestId } = render(() => <RaceProgressBars />);
    expect(getByTestId("mp-progress")).toHaveClass(
      "max-[601px]:gap-y-1",
      "max-[601px]:py-2",
    );
  });

  it("8 players: unchanged, visible (you), no pill, no tight spacing", () => {
    Store.setRoom(room(8));
    const { container, getByTestId } = render(() => <RaceProgressBars />);
    const mine = row(container, "me");
    expect(within(mine).queryByTestId("mp-progress-you")).toBeNull();
    expect(within(mine).getByText("(you)")).not.toHaveClass("sr-only");
    expect(within(mine).getByTestId("mp-progress-swatch")).not.toHaveClass(
      "hidden",
    );
    expect(getByTestId("mp-progress")).not.toHaveClass("max-[601px]:gap-y-1");
    expect(container.querySelector("[data-testid='mp-progress-summary']")).toBe(
      null,
    );
  });
});
