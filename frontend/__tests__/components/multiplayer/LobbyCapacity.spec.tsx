import { cleanup, render } from "@solidjs/testing-library";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { RoomState } from "../../../src/ts/multiplayer/protocol";

vi.mock("../../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (f: string) => f === "openRooms" || f === "privateRooms16",
}));
vi.mock("../../../src/ts/multiplayer/race", () => ({
  backToLobby: vi.fn(),
  kickPlayer: vi.fn(),
  leaveRoom: vi.fn(),
  rematch: vi.fn(),
  reportPlayer: vi.fn(),
  rerollName: vi.fn(),
  setReady: vi.fn(),
  setRoomOpen: vi.fn(),
  startRace: vi.fn(),
  updateSettings: vi.fn(),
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
const { Lobby } = await import("../../../src/ts/multiplayer/components/Lobby");

const players = (n: number): RoomState["players"] =>
  Array.from({ length: n }, (_, i) => ({
    id: i === 0 ? "host" : `p${i}`,
    name: `Pug${i}`,
    isBot: false,
    color: `opp${i + 1}`,
    ready: false,
    inLobby: false,
    connected: true,
    character: "puggie",
    progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
    finished: false,
  })) as RoomState["players"];

const room = (n: number, extra: Partial<RoomState> = {}): RoomState => ({
  code: "ABCD2345",
  hostId: "host",
  phase: "lobby",
  settings: {
    mode: "time",
    mode2: 30,
    punctuation: false,
    numbers: false,
    language: "english",
  },
  settingsVersion: 1,
  open: false,
  quickMatch: false,
  players: players(n),
  ...extra,
});

const show = (r: RoomState, me = "host"): ReturnType<typeof render> => {
  Store.setMyId(me);
  Store.setRoom(r);
  return render(() => <Lobby room={r} />);
};

describe("Lobby capacity (16-player private rooms)", () => {
  beforeEach(() => {
    Store.setServerFeatures({
      characterSelect: false,
      openRooms: true,
      quickMatch: false,
      report: false,
      privateRooms16: true,
    });
  });
  afterEach(() => cleanup());

  it("shows the room's own max in the count and share line", () => {
    const { getByText } = show(room(12, { maxPlayers: 16 }));
    expect(getByText(/players · 12\/16/)).toBeInTheDocument();
    expect(getByText(/up to 16 typists/)).toBeInTheDocument();
  });

  it("falls back to 8 when the server sends no maxPlayers", () => {
    const { getByText } = show(room(3));
    expect(getByText(/players · 3\/8/)).toBeInTheDocument();
    expect(getByText(/up to 8 typists/)).toBeInTheDocument();
  });

  it("private room with more than 8: Open switch disabled with a note", () => {
    const { getByTestId } = show(room(9, { maxPlayers: 16 }));
    const toggle = getByTestId("mp-open-toggle");
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute("aria-describedby", "mp-open-too-large");
    expect(getByTestId("mp-open-too-large")).toHaveTextContent(
      "Open rooms hold up to 8 players",
    );
  });

  it("8 or fewer: Open switch enabled, no note", () => {
    const { getByTestId, queryByTestId } = show(room(8, { maxPlayers: 16 }));
    expect(getByTestId("mp-open-toggle")).toBeEnabled();
    expect(queryByTestId("mp-open-too-large")).toBeNull();
  });

  it("guests never see the note", () => {
    const { queryByTestId } = show(room(10, { maxPlayers: 16 }), "p1");
    expect(queryByTestId("mp-open-too-large")).toBeNull();
  });
});
