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
const { lobbyNicknameEditable } =
  await import("../../src/ts/multiplayer/components/LobbyNickname");

function receive(msg: ServerMessage): void {
  fakeClient.handlers?.onMessage(msg);
}
function welcome(privateNicknames: boolean | undefined): ServerMessage {
  return {
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
    features: {
      characterSelect: false,
      openRooms: false,
      quickMatch: false,
      report: false,
      ...(privateNicknames === undefined ? {} : { privateNicknames }),
    },
  };
}

const player = (
  id: string,
  patch: Partial<RoomState["players"][number]> = {},
): RoomState["players"][number] => ({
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

function roomState(
  me: Partial<RoomState["players"][number]> = {},
  overrides: Partial<RoomState> = {},
): ServerMessage {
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
    players: [player("me", { name: "ZippyPug42", ...me }), player("them")],
    ...overrides,
  };
}

const custom = (name: string): Partial<RoomState["players"][number]> => ({
  name,
  isCustomName: true,
  generatedName: "ZippyPug42",
});

const KEY = "puggie-private-nickname";
const lastSent = (): ClientMessage | undefined => fakeClient.sent.at(-1);

beforeEach(() => {
  localStorage.clear();
  clientFlags.clear();
  clientFlags.add("privateNicknames");
  Race.leaveRoom();
  Race.cancelNicknameEntry();
  Store.setMyId(undefined);
  Store.setServerFeatures(undefined);
  fakeClient.sent = [];
  notify.error.mockClear();
});
afterEach(() => {
  Race.cancelNicknameEntry();
});

describe("enterPrivateRoom", () => {
  it("waits for welcome (connecting), then prompts", () => {
    Race.enterPrivateRoom({ kind: "create" });
    expect(Store.nicknameFlow()).toEqual({
      entry: { kind: "create" },
      stage: "connecting",
    });
    expect(fakeClient.sent).toEqual([]);
    receive(welcome(true));
    expect(Store.nicknameFlow()?.stage).toBe("prompt");
    expect(Store.myGeneratedName()).toBe("ZippyPug42");
    expect(fakeClient.sent).toEqual([]);
  });

  it("an old server (no feature) skips the prompt and joins straight away", () => {
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    receive(welcome(undefined));
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(fakeClient.sent).toEqual([{ type: "room:join", code: "ABCD2345" }]);
  });

  it("the client flag off skips the prompt without waiting", () => {
    clientFlags.clear();
    Race.enterPrivateRoom({ kind: "create" });
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(fakeClient.sent).toEqual([
      { type: "room:create", settings: undefined },
    ]);
  });

  it("prompts at once when welcome already arrived", () => {
    receive(welcome(true));
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    expect(Store.nicknameFlow()).toEqual({
      entry: { kind: "join", code: "ABCD2345" },
      stage: "prompt",
    });
  });
});

describe("submitNicknameEntry", () => {
  beforeEach(() => receive(welcome(true)));

  it("create carries the trimmed nickname and saves it on success", () => {
    Race.enterPrivateRoom({ kind: "create" });
    Race.submitNicknameEntry("  Speedy  ");
    expect(lastSent()).toEqual({
      type: "room:create",
      settings: undefined,
      nickname: "Speedy",
    });
    expect(Store.nicknameFlow()?.stage).toBe("sending");
    receive(roomState(custom("Speedy")));
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(localStorage.getItem(KEY)).toBe("Speedy");
    expect(Store.myName()).toBe("Speedy");
    expect(Store.myGeneratedName()).toBe("ZippyPug42");
  });

  it("join keeps the code and caps at 16 characters", () => {
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    Race.submitNicknameEntry("abcdefghijklmnopqrstu");
    expect(lastSent()).toEqual({
      type: "room:join",
      code: "ABCD2345",
      nickname: "abcdefghijklmnop",
    });
  });

  it("blank plays as the pug name and forgets the saved nickname", () => {
    localStorage.setItem(KEY, "Old");
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    Race.submitNicknameEntry("   ");
    expect(lastSent()).toEqual({ type: "room:join", code: "ABCD2345" });
    receive(roomState());
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  for (const code of [
    "INVALID_NICKNAME",
    "NICKNAME_TAKEN",
    "NICKNAME_UNAVAILABLE",
    "RATE_LIMITED",
  ] as const) {
    it(`${code} goes back to the prompt inline, code kept, no toast`, () => {
      localStorage.setItem(KEY, "Old");
      Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
      Race.submitNicknameEntry("Speedy");
      receive({ type: "error", code, message: "pick another" });
      expect(Store.nicknameFlow()).toEqual({
        entry: { kind: "join", code: "ABCD2345" },
        stage: "prompt",
        error: "pick another",
      });
      expect(notify.error).not.toHaveBeenCalled();
      expect(localStorage.getItem(KEY)).toBe("Old");
    });
  }

  it("another error (room not found) closes the prompt and toasts", () => {
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    Race.submitNicknameEntry("Speedy");
    receive({ type: "error", code: "ROOM_NOT_FOUND", message: "no room" });
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(notify.error).toHaveBeenCalled();
  });

  it("does nothing unless the prompt is showing", () => {
    Race.submitNicknameEntry("Speedy");
    expect(fakeClient.sent).toEqual([]);
  });

  it("cancel closes the prompt without sending", () => {
    Race.enterPrivateRoom({ kind: "create" });
    Race.cancelNicknameEntry();
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(fakeClient.sent).toEqual([]);
  });
});

describe("setNickname (lobby)", () => {
  beforeEach(() => {
    receive(welcome(true));
    receive(roomState());
    fakeClient.sent = [];
  });

  it("sends player:nickname, pending until the room shows it, then saves", () => {
    Race.setNickname(" Speedy ");
    expect(lastSent()).toEqual({ type: "player:nickname", nickname: "Speedy" });
    expect(Store.lobbyNicknamePending()).toBe(true);
    // someone else's change does not settle ours
    receive(roomState({}, { settingsVersion: 2 }));
    expect(Store.lobbyNicknamePending()).toBe(true);
    receive(roomState(custom("Speedy")));
    expect(Store.lobbyNicknamePending()).toBe(false);
    expect(localStorage.getItem(KEY)).toBe("Speedy");
  });

  it("blank clears the custom name and forgets the saved one", () => {
    localStorage.setItem(KEY, "Speedy");
    receive(roomState(custom("Speedy")));
    Race.setNickname("");
    expect(lastSent()).toEqual({ type: "player:nickname", nickname: "" });
    receive(roomState());
    expect(Store.lobbyNicknamePending()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("blank while on the pug name sends nothing, only forgets", () => {
    localStorage.setItem(KEY, "Speedy");
    Race.setNickname("");
    expect(fakeClient.sent).toEqual([]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("shows the server error inline, no toast", () => {
    Race.setNickname("Speedy");
    receive({ type: "error", code: "NICKNAME_TAKEN", message: "taken" });
    expect(Store.lobbyNicknamePending()).toBe(false);
    expect(Store.lobbyNicknameError()).toBe("taken");
    expect(notify.error).not.toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it("listing the room in Open Rooms ends the pending change", () => {
    Race.setNickname("Speedy");
    receive(roomState({}, { open: true }));
    expect(Store.lobbyNicknamePending()).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe("kids flow", () => {
  const currentRoom = (): RoomState => {
    const r = Store.room();
    if (r === undefined) throw new Error("no room");
    return r;
  };
  beforeEach(() => {
    sessionStorage.setItem("puggie-kids-flow", "1");
  });
  afterEach(() => {
    sessionStorage.removeItem("puggie-kids-flow");
  });

  it("turns private nicknames off even with the flag and server on", () => {
    receive(welcome(true));
    expect(Store.kidsFlow()).toBe(true);
    expect(Store.privateNicknamesOn()).toBe(false);
    sessionStorage.removeItem("puggie-kids-flow");
    expect(Store.privateNicknamesOn()).toBe(true);
  });

  it("skips the prompt (no connecting stage) and enters without a nickname", () => {
    localStorage.setItem(KEY, "Speedy");
    Race.enterPrivateRoom({ kind: "create" });
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(fakeClient.sent).toEqual([
      { type: "room:create", settings: undefined },
    ]);
    receive(welcome(true));
    expect(Store.nicknameFlow()).toBeUndefined();
    Race.enterPrivateRoom({ kind: "join", code: "ABCD2345" });
    expect(Store.nicknameFlow()).toBeUndefined();
    expect(lastSent()).toEqual({ type: "room:join", code: "ABCD2345" });
  });

  it("hides the lobby editor and setNickname sends nothing", () => {
    receive(welcome(true));
    receive(roomState());
    fakeClient.sent = [];
    expect(lobbyNicknameEditable(currentRoom())).toBe(false);
    Race.setNickname("Speedy");
    expect(fakeClient.sent).toEqual([]);
    expect(Store.lobbyNicknamePending()).toBe(false);
    sessionStorage.removeItem("puggie-kids-flow");
    expect(lobbyNicknameEditable(currentRoom())).toBe(true);
  });

  it("never writes puggie-private-nickname, even if a prompt was already open", () => {
    sessionStorage.removeItem("puggie-kids-flow");
    receive(welcome(true));
    Race.enterPrivateRoom({ kind: "create" });
    expect(Store.nicknameFlow()?.stage).toBe("prompt");
    sessionStorage.setItem("puggie-kids-flow", "1");
    Race.submitNicknameEntry("Speedy");
    expect(lastSent()).toEqual({ type: "room:create", settings: undefined });
    // even a room that echoes a custom name back is not remembered
    receive(roomState(custom("Speedy")));
    expect(localStorage.getItem(KEY)).toBeNull();
  });
});

describe("open room creation never flashes the nickname editor (F3)", () => {
  const currentRoom = (): RoomState => {
    const r = Store.room();
    if (r === undefined) throw new Error("no room");
    return r;
  };

  it("hides lobbyNicknameEditable while open:true is in flight after createRoom({ open: true })", () => {
    clientFlags.add("openRooms");
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
      features: {
        characterSelect: false,
        openRooms: true,
        quickMatch: false,
        report: false,
        privateNicknames: true,
      },
    });
    Race.createRoom(undefined, { open: true });
    expect(Store.openingRoom()).toBe(true);
    // Server replies with initial room:state (open: false) before room:setOpen completes
    receive(roomState({}, { open: false }));
    expect(Store.openingRoom()).toBe(true);
    expect(lobbyNicknameEditable(currentRoom())).toBe(false);
    expect(lastSent()).toEqual({ type: "room:setOpen", open: true });
    // Once room:state arrives with open: true, openingRoom clears and editor stays hidden
    receive(roomState({}, { open: true }));
    expect(Store.openingRoom()).toBe(false);
    expect(lobbyNicknameEditable(currentRoom())).toBe(false);
  });

  it("resets openingRoom on error or leave so a later private room still shows the editor", () => {
    clientFlags.add("openRooms");
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
      features: {
        characterSelect: false,
        openRooms: true,
        quickMatch: false,
        report: false,
        privateNicknames: true,
      },
    });
    Race.createRoom(undefined, { open: true });
    expect(Store.openingRoom()).toBe(true);
    receive({ type: "error", code: "BAD_MESSAGE", message: "boom" });
    expect(Store.openingRoom()).toBe(false);

    Race.createRoom(undefined, { open: false });
    receive(roomState({}, { open: false }));
    expect(Store.openingRoom()).toBe(false);
    expect(lobbyNicknameEditable(currentRoom())).toBe(true);
  });
});
