import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ClientMessage,
  RoomState,
  ServerMessage,
} from "../../src/ts/multiplayer/protocol";

const fakeClient = vi.hoisted(() => ({
  sent: [] as ClientMessage[],
  handlers: undefined as
    | {
        onMessage: (m: ServerMessage) => void;
        onTerminated: (code: number) => void;
      }
    | undefined,
}));

vi.mock("../../src/ts/multiplayer/client", () => ({
  MultiplayerClient: class {
    constructor(handlers: typeof fakeClient.handlers) {
      fakeClient.handlers = handlers;
    }
    get connected(): boolean {
      return true;
    }
    connect(): void {
      // messages are injected
    }
    send(msg: ClientMessage): void {
      fakeClient.sent.push(msg);
    }
    serverNow(): number {
      return Date.now();
    }
  },
}));
const clientFlags = vi.hoisted(() => new Set<string>());
vi.mock("../../src/ts/multiplayer/feature-flags", () => ({
  isFlagEnabled: (flag: string) => clientFlags.has(flag),
}));
vi.mock("../../src/ts/config/store", () => ({ Config: {} }));
vi.mock("../../src/ts/config/setters", () => ({ setConfig: () => true }));
vi.mock("../../src/ts/config/persistence", () => ({
  saveFullConfigToLocalStorage: vi.fn(),
}));
vi.mock("../../src/ts/events/navigation", () => ({
  navigationEvent: { dispatch: vi.fn() },
}));
vi.mock("../../src/ts/states/core", () => ({ getActivePage: () => "test" }));
const notify = vi.hoisted(() => ({ error: vi.fn(), notice: vi.fn() }));
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: notify.error,
  showNoticeNotification: notify.notice,
}));
vi.mock("../../src/ts/states/test", () => ({
  getActiveWordIndex: () => 0,
  isResultCalculating: () => false,
  isTestActive: () => false,
  isTestRestarting: () => false,
}));
vi.mock("../../src/ts/test/events/data", () => ({
  getCurrentInput: () => "",
}));
vi.mock("../../src/ts/test/events/live-cache", () => ({
  getLiveCachedIncorrectInputs: () => 0,
}));
vi.mock("../../src/ts/test/test-logic", () => ({
  restart: vi.fn(async () => undefined),
  startTest: vi.fn(() => true),
  stop: vi.fn(),
}));
vi.mock("../../src/ts/input/handlers/insert-text", () => ({
  emulateInsertText: vi.fn(async () => undefined),
}));
vi.mock("../../src/ts/test/test-ui", () => ({
  focusWords: vi.fn(),
  isMounted: () => true,
}));
vi.mock("../../src/ts/test/test-words", () => ({
  words: { get: () => ({ text: "the" }) },
}));

const Race = await import("../../src/ts/multiplayer/race");
const Store = await import("../../src/ts/multiplayer/store");

type Player = RoomState["players"][number];

function receive(msg: ServerMessage): void {
  fakeClient.handlers?.onMessage(msg);
}
function welcome(accessories: boolean | undefined): ServerMessage {
  return {
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
    features: {
      characterSelect: true,
      openRooms: false,
      quickMatch: false,
      report: false,
      ...(accessories === undefined ? {} : { accessories }),
    },
  };
}
const player = (id: string, patch: Partial<Player> = {}): Player => ({
  id,
  name: `${id}Pug`,
  isBot: false,
  color: "opp1",
  ready: false,
  inLobby: false,
  connected: true,
  character: "puggie",
  progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
  finished: false,
  ...patch,
});
function roomState(me: Partial<Player>, them: Partial<Player>): ServerMessage {
  return {
    type: "room:state",
    code: "ABCD2345",
    hostId: "me",
    phase: "lobby",
    settings: {
      mode: "words",
      mode2: 10,
      punctuation: false,
      numbers: false,
      language: "english",
    },
    settingsVersion: 1,
    open: false,
    quickMatch: false,
    players: [player("me", me), player("them", them)],
  };
}

const DEC = new Date(2026, 11, 20, 12);
const JUL = new Date(2026, 6, 20, 12);
const KEY = "puggie-accessory";
const accessorySends = (): ClientMessage[] =>
  fakeClient.sent.filter((m) => m.type === "player:accessory");

/** connect + sit in a room where we wear `mine` and they wear `theirs` */
function joinRoom(
  feature: boolean | undefined,
  mine?: string,
  theirs?: string,
): void {
  Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
  receive(welcome(feature));
  receive(
    roomState(
      mine === undefined ? {} : ({ accessory: mine } as Partial<Player>),
      theirs === undefined ? {} : ({ accessory: theirs } as Partial<Player>),
    ),
  );
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: DEC });
  localStorage.clear();
  clientFlags.clear();
  clientFlags.add("seasonalAccessories");
  Race.leaveRoom();
  Store.setMyId(undefined);
  Store.setServerFeatures(undefined);
  Store.setSavedAccessory("none");
  fakeClient.sent = [];
});
afterEach(() => {
  Race.leaveRoom();
  vi.useRealTimers();
});

describe("accessoriesOn", () => {
  it("needs the client flag and an active season", () => {
    expect(Store.accessoriesOn()).toBe(true);
    clientFlags.clear();
    expect(Store.accessoriesOn()).toBe(false);
    clientFlags.add("seasonalAccessories");
    vi.setSystemTime(JUL);
    expect(Store.accessoriesOn()).toBe(false);
  });
});

describe("solo (no room)", () => {
  it("setAccessory saves the pick and myAccessory reflects it", () => {
    Race.setAccessory("beanie");
    expect(localStorage.getItem(KEY)).toBe("beanie");
    expect(Store.myAccessory()).toBe("beanie");
    expect(accessorySends()).toEqual([]);
    Race.setAccessory("none");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(Store.myAccessory()).toBe("none");
  });

  it("flag off: shows none but keeps the saved pick", () => {
    Race.setAccessory("top-hat");
    clientFlags.clear();
    expect(Store.myAccessory()).toBe("none");
    expect(Store.playerAccessory({ id: "x", accessory: "top-hat" })).toBe(
      "none",
    );
    expect(localStorage.getItem(KEY)).toBe("top-hat");
  });

  it("out of season: falls back to none", () => {
    Race.setAccessory("party-hat");
    vi.setSystemTime(JUL);
    expect(Store.myAccessory()).toBe("none");
  });
});

describe("in a room", () => {
  it("server feature on: sends picks, shows seats' accessories", () => {
    Race.setAccessory("earmuffs");
    joinRoom(true, "beanie", "top-hat");
    expect(Store.myAccessory()).toBe("beanie");
    expect(Store.playerAccessory({ id: "them", accessory: "top-hat" })).toBe(
      "top-hat",
    );
    // a tampered / out-of-season id from the wire renders bare
    expect(
      Store.playerAccessory({
        id: "them",
        accessory: "crown" as Player["accessory"],
      }),
    ).toBe("none");
    fakeClient.sent = [];
    Race.setAccessory("snowflake-bow");
    expect(accessorySends()).toEqual([
      { type: "player:accessory", accessory: "snowflake-bow" },
    ]);
    expect(localStorage.getItem(KEY)).toBe("snowflake-bow");
  });

  it.each([false, undefined])(
    "server feature %s: nothing sent, own saved pick only, others bare",
    (feature) => {
      Race.setAccessory("beanie");
      joinRoom(feature, undefined, "top-hat");
      expect(Store.myAccessory()).toBe("beanie");
      expect(Store.playerAccessory({ id: "me" })).toBe("beanie");
      expect(Store.playerAccessory({ id: "them", accessory: "top-hat" })).toBe(
        "none",
      );
      fakeClient.sent = [];
      Race.setAccessory("top-hat");
      expect(accessorySends()).toEqual([]);
      expect(Store.myAccessory()).toBe("top-hat");
    },
  );

  it("out of season: everyone bare even with the server feature", () => {
    joinRoom(true, "beanie", "top-hat");
    vi.setSystemTime(JUL);
    expect(Store.myAccessory()).toBe("none");
    expect(Store.playerAccessory({ id: "them", accessory: "top-hat" })).toBe(
      "none",
    );
  });
});
