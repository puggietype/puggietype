import { cleanup, render, waitFor } from "@solidjs/testing-library";
import { createSignal, Show } from "solid-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AccessoryId } from "../../src/ts/accessories/seasons";
import type {
  Character,
  CharacterImageFrame,
} from "../../src/ts/components/pages/test/character-frames";
import type { PugFrame } from "../../src/ts/components/pages/test/pug-frames";
import type { OpponentFrame } from "../../src/ts/multiplayer/opponent-dog";
import type { RoomState } from "../../src/ts/multiplayer/protocol";

// QA F-06: the accessory must take the pose of the dog frame on screen

const [hands, setHands] = createSignal({ left: false, right: false });
const [character, setCharacter] = createSignal<Character>("corgie");
const [accessory] = createSignal<AccessoryId>("snowflake-bow");
const [oppFrame, setOppFrame] = createSignal<OpponentFrame>("idle");

/** pending loads per character; a held one resolves on release */
const held = new Map<Character, Array<() => void>>();
const hold = new Set<Character>();
const release = (c: Character): void => {
  hold.delete(c);
  for (const done of held.get(c) ?? []) done();
  held.delete(c);
};

vi.mock("../../src/ts/config/store", () => ({
  getConfig: { monkey: true, blindMode: false },
}));
vi.mock("../../src/ts/states/monkey", () => ({ getMonkeyState: hands }));
vi.mock("../../src/ts/states/test", () => ({
  isTestActive: () => true,
  currentLiveStats: {},
}));
vi.mock("../../src/ts/components/common/anime", () => ({ AnimeShow: Show }));
vi.mock("../../src/ts/utils/misc", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  prefersReducedMotion: () => false,
}));
vi.mock(
  "../../src/ts/components/pages/test/pug-fast",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getHalfFrameMs: () => 1,
  }),
);
vi.mock(
  "../../src/ts/components/pages/test/character-frames",
  async (importOriginal) => ({
    ...(await importOriginal<object>()),
    prefetchCharacters: vi.fn(),
    loadCharacterSvg: vi.fn(
      async (c: Character, f: string) =>
        new Promise<string>((resolve) => {
          const done = (): void => resolve(`<svg data-dog="${c}-${f}"></svg>`);
          if (hold.has(c)) held.set(c, [...(held.get(c) ?? []), done]);
          else done();
        }),
    ),
  }),
);
vi.mock("../../src/ts/multiplayer/store", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  myCharacter: character,
  myAccessory: accessory,
  playerAccessory: () => accessory(),
}));
vi.mock("../../src/ts/multiplayer/opponent-dog", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  opponentFrame: () => oppFrame(),
}));
// states/test's real module loads keyboard layouts on import
vi.mock("../../src/ts/utils/json-data", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  getLayout: vi.fn(async () => ({ keys: {} })),
}));

const { accessoryPose, accessoryPoseTransform, renderAccessoryBody } =
  await import("../../src/ts/accessories/art");
const { Pug } = await import("../../src/ts/components/pages/test/Pug");
const { OpponentDogs } =
  await import("../../src/ts/multiplayer/components/OpponentDogs");
const { CharacterImage } =
  await import("../../src/ts/multiplayer/components/CharacterImage");
const Store = await import("../../src/ts/multiplayer/store");

function q<T extends Element = Element>(root: Element, sel: string): T {
  const el = root.querySelector<T>(sel);
  if (el === null) throw new Error(`no ${sel}`);
  return el;
}

function poseGroup(root: Element): SVGGElement {
  const g = root.querySelector<SVGGElement>("g[data-accessory-pose]");
  if (g === null) throw new Error("no accessory pose group");
  return g;
}

/** the overlay sits in the pose of `frame`, worn by `c` */
function expectPose(
  root: Element,
  frame: CharacterImageFrame | PugFrame,
  c: Character,
): void {
  const g = poseGroup(root);
  expect(g.getAttribute("data-accessory-pose")).toBe(accessoryPose(frame));
  expect(g.getAttribute("transform")).toBe(
    accessoryPoseTransform(frame) ?? null,
  );
  // round-trip through the dom so serialisation matches
  const want = document.createElementNS("http://www.w3.org/2000/svg", "g");
  want.innerHTML = renderAccessoryBody(c, accessory());
  expect(g.innerHTML).toBe(want.innerHTML);
}

afterEach(() => {
  cleanup();
  hold.clear();
  held.clear();
});

describe("Pug overlay follows the typing frame", () => {
  beforeEach(() => {
    setHands({ left: false, right: false });
    setCharacter("corgie");
  });

  it("moves with every paw frame without rebuilding the item", async () => {
    const { container } = render(() => <Pug />);
    const dog = (): HTMLElement =>
      q<HTMLElement>(container, "[data-ui-element='pug']");
    const overlay = (): Element =>
      q(container, "[data-ui-element='pug-accessory']");
    await waitFor(() => overlay());
    expectPose(overlay(), "idle", "corgie");
    const item = poseGroup(overlay()).firstElementChild;
    expect(item).not.toBeNull();

    const seen = new Set<string>();
    const check = (): void => {
      const f = dog().dataset["frame"] as PugFrame;
      seen.add(f);
      expectPose(overlay(), f, "corgie");
    };

    // one paw down: half frame, then the full one
    setHands({ left: true, right: false });
    check();
    expect(dog().dataset["frame"]).toBe("leftHalf");
    await waitFor(() => expect(dog().dataset["frame"]).toBe("left"));
    check();
    setHands({ left: true, right: true });
    check();
    expect(dog().dataset["frame"]).toBe("both");
    setHands({ left: false, right: true });
    check();
    setHands({ left: false, right: false });
    check();
    expect(dog().dataset["frame"]).toBe("rightHalf");
    await waitFor(() => expect(dog().dataset["frame"]).toBe("idle"));
    check();

    expect(seen).toEqual(
      new Set(["leftHalf", "left", "both", "right", "rightHalf", "idle"]),
    );
    // only the wrapper's attributes changed
    expect(poseGroup(overlay()).firstElementChild).toBe(item);
  });

  it("keeps the shown dog's item until the new pick's frames load", async () => {
    const { container } = render(() => <Pug />);
    const overlay = (): Element =>
      q(container, "[data-ui-element='pug-accessory']");
    await waitFor(() => overlay());
    setHands({ left: true, right: true });

    hold.add("puggie");
    setCharacter("puggie");
    await Promise.resolve();
    // corgie frames still on screen: corgie fit, current pose
    expect(container.innerHTML).toContain('data-dog="corgie-both"');
    expectPose(overlay(), "both", "corgie");

    release("puggie");
    await waitFor(() =>
      expect(container.innerHTML).toContain('data-dog="puggie-both"'),
    );
    expectPose(overlay(), "both", "puggie");
  });
});

const seat = (id: string): RoomState["players"][number] => ({
  id,
  name: id,
  isBot: false,
  color: "bg-red-500" as RoomState["players"][number]["color"],
  ready: true,
  inLobby: false,
  connected: true,
  character: "corgie",
  progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
  finished: false,
});

describe("OpponentDogs overlay follows the paw frame", () => {
  beforeEach(() => {
    setOppFrame("idle");
    Store.setMyId("me");
    Store.setOpponentProgress([]);
    Store.setRoom({
      code: "ABCD2345",
      hostId: "me",
      phase: "racing",
      settings: { mode: "time", mode2: 30 },
      players: [seat("me"), seat("opp")],
    } as unknown as RoomState);
  });

  it("swaps the pose with idle, paws and the winner frame", async () => {
    const { container } = render(() => <OpponentDogs />);
    const overlay = (): Element =>
      q(container, "[data-testid='mp-opponent-accessory']");
    const dog = (): HTMLElement =>
      q<HTMLElement>(container, "[data-player-id='opp']");
    await waitFor(() => overlay());
    const item = poseGroup(overlay()).firstElementChild;

    for (const f of ["idle", "left", "right", "idle", "winnerSmall"] as const) {
      setOppFrame(f);
      expect(dog().dataset["frame"]).toBe(f);
      expectPose(overlay(), f, "corgie");
    }
    // left/right differ from idle; winner differs from both
    expect(accessoryPoseTransform("left")).not.toBe(
      accessoryPoseTransform("idle"),
    );
    expect(poseGroup(overlay()).firstElementChild).toBe(item);
  });
});

describe("CharacterImage overlay follows the loaded frame", () => {
  it("poses for the frame on screen while the next one loads", async () => {
    const [frame, setFrame] = createSignal<CharacterImageFrame>("idle");
    const { container } = render(() => (
      <CharacterImage
        character="corgie"
        frame={frame()}
        accessory="snowflake-bow"
      />
    ));
    await waitFor(() => expect(container.querySelector("g")).not.toBeNull());
    expectPose(container, "idle", "corgie");

    hold.add("corgie");
    setFrame("winner");
    await Promise.resolve();
    expect(container.innerHTML).toContain('data-dog="corgie-idle"');
    expectPose(container, "idle", "corgie");

    release("corgie");
    await waitFor(() =>
      expect(container.innerHTML).toContain('data-dog="corgie-winner"'),
    );
    expectPose(container, "winner", "corgie");
  });
});
