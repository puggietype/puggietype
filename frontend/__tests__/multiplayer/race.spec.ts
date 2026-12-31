import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type {
  ClientMessage,
  RoomState,
  ServerMessage,
} from "../../src/ts/multiplayer/protocol";

// ---- mocked engine + app surroundings

const engine = vi.hoisted(() => ({
  config: {} as Record<string, unknown>,
  testActive: false,
  resultCalculating: false,
  firstWord: undefined as string | undefined,
  page: "test",
  wordIndex: 0,
  input: "",
  emulated: [] as string[],
  /** race input lock as seen inside / after the sync part of each replayed insert */
  lockedInCall: [] as boolean[],
  lockedAfterCall: [] as boolean[],
  isLocked: (() => false) as () => boolean,
  restart: vi.fn(async () => undefined),
  startTest: vi.fn((_now: number) => true),
  stop: vi.fn(),
  navigate: vi.fn(),
  saveFull: vi.fn(),
}));

const fakeClient = vi.hoisted(() => ({
  sent: [] as ClientMessage[],
  connected: true,
  connects: 0,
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
      return fakeClient.connected;
    }
    connect(): void {
      // no real socket, messages are injected
      fakeClient.connects++;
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
vi.mock("../../src/ts/config/store", () => ({ Config: engine.config }));
vi.mock("../../src/ts/config/setters", () => ({
  setConfig: (key: string, value: unknown) => {
    engine.config[key] = value;
    return true;
  },
}));
vi.mock("../../src/ts/config/persistence", () => ({
  saveFullConfigToLocalStorage: engine.saveFull,
}));
vi.mock("../../src/ts/events/navigation", () => ({
  navigationEvent: { dispatch: engine.navigate },
}));
vi.mock("../../src/ts/states/core", () => ({
  getActivePage: () => engine.page,
}));
const notices = vi.hoisted(() => vi.fn());
vi.mock("../../src/ts/states/notifications", () => ({
  showErrorNotification: vi.fn(),
  showNoticeNotification: notices,
}));
vi.mock("../../src/ts/states/test", () => ({
  getActiveWordIndex: () => engine.wordIndex,
  isResultCalculating: () => engine.resultCalculating,
  isTestActive: () => engine.testActive,
  isTestRestarting: () => false,
}));
vi.mock("../../src/ts/test/events/data", () => ({
  getCurrentInput: () => engine.input,
}));
vi.mock("../../src/ts/test/events/live-cache", () => ({
  getLiveCachedIncorrectInputs: () => 0,
}));
vi.mock("../../src/ts/test/test-logic", () => ({
  restart: engine.restart,
  startTest: engine.startTest,
  stop: engine.stop,
}));
vi.mock("../../src/ts/input/handlers/insert-text", () => ({
  emulateInsertText: async ({ data }: { data: string }) => {
    engine.emulated.push(data);
    engine.lockedInCall.push(engine.isLocked());
    await Promise.resolve();
    engine.lockedAfterCall.push(engine.isLocked());
  },
}));
vi.mock("../../src/ts/test/test-ui", () => ({
  focusWords: vi.fn(),
  isMounted: () => true,
}));
vi.mock("../../src/ts/test/test-words", () => ({
  words: { get: () => ({ text: engine.firstWord }) },
}));

const AgeGate = await import("../../src/ts/multiplayer/age-gate");
const Race = await import("../../src/ts/multiplayer/race");
const Hooks = await import("../../src/ts/multiplayer/engine-hooks");
const Store = await import("../../src/ts/multiplayer/store");
const { getClientId, __resetClientIdForTests } =
  await import("../../src/ts/multiplayer/client-id");

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
engine.isLocked = Hooks.isRaceInputLocked;

// ---- helpers

const USER_CONFIG = {
  funbox: ["mirror"],
  lazyMode: true,
  difficulty: "master",
  minWpm: "custom",
  minAcc: "off",
  minBurst: "off",
  stopOnError: "word",
  mode: "quote",
  time: 60,
  words: 50,
  punctuation: false,
  numbers: true,
  language: "german",
};

const WORDS = ["the", "quick", "fox"];

function receive(msg: ServerMessage): void {
  fakeClient.handlers?.onMessage(msg);
}

function roomState(overrides: Partial<RoomState> = {}): ServerMessage {
  return {
    type: "room:state",
    code: "ABC234",
    hostId: "me",
    phase: "lobby",
    settings: {
      mode: "words",
      mode2: 10,
      punctuation: true,
      numbers: false,
      language: "english",
    },
    settingsVersion: 1,
    open: false,
    quickMatch: false,
    players: [
      {
        id: "me",
        name: "me",
        isBot: false,
        color: "opp1",
        ready: true,
        inLobby: false,
        connected: true,
        character: "puggie",
        progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
        finished: false,
      },
    ],
    ...overrides,
  };
}

function countdown(
  startAt = Date.now() + 3500,
  raceId?: string,
): ServerMessage {
  return {
    type: "race:countdown",
    startAt,
    words: WORDS,
    settings: {
      mode: "words",
      mode2: 10,
      punctuation: true,
      numbers: false,
      language: "english",
    },
    ...(raceId === undefined ? {} : { raceId }),
  };
}

async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await vi.advanceTimersByTimeAsync(0);
}

async function startCountdown(startAt?: number): Promise<void> {
  receive({
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
  });
  receive(roomState({ phase: "countdown" }));
  receive(countdown(startAt));
  await flush();
}

describe("race lifecycle", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    AgeGate.confirmAge();
    Object.assign(engine.config, structuredClone(USER_CONFIG));
    engine.testActive = false;
    engine.resultCalculating = false;
    engine.firstWord = WORDS[0];
    engine.page = "test";
    engine.wordIndex = 0;
    engine.input = "";
    engine.emulated = [];
    engine.lockedInCall = [];
    engine.lockedAfterCall = [];
    engine.restart.mockClear();
    engine.startTest.mockReset();
    engine.startTest.mockImplementation(() => true);
    engine.stop.mockClear();
    engine.navigate.mockClear();
    engine.saveFull.mockClear();
    fakeClient.sent = [];
  });
  afterEach(() => {
    Race.leaveRoom();
    vi.useRealTimers();
  });

  it("applies room settings, feeds the words and locks input on countdown", async () => {
    await startCountdown();
    expect(engine.config).toMatchObject({
      mode: "words",
      words: 10,
      punctuation: true,
      numbers: false,
      language: "english",
      funbox: [],
      lazyMode: false,
      difficulty: "normal",
      stopOnError: "off",
    });
    expect(Hooks.getRaceWord(1)).toBe("quick");
    expect(Hooks.isRaceInputLocked()).toBe(true);
    expect(Hooks.isRaceRestartLocked()).toBe(true);
    expect(engine.restart).toHaveBeenCalledTimes(1);
  });

  it("locks restarts from the countdown on; only the race's own regenerate gets through", async () => {
    const lockSeen: boolean[] = [];
    engine.restart.mockImplementationOnce(async () => {
      lockSeen.push(Hooks.isRaceRestartLocked());
    });
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
    });
    receive(roomState({ phase: "countdown" }));
    receive(countdown(Date.now() + 3000));
    // locked synchronously, before the async setup runs
    expect(Hooks.isRaceRestartLocked()).toBe(true);
    await flush();
    expect(lockSeen).toEqual([false]);
    expect(Hooks.isRaceRestartLocked()).toBe(true);
    await vi.advanceTimersByTimeAsync(3000);
    expect(Hooks.isRaceRestartLocked()).toBe(true);
    Race.leaveRoom();
    expect(Hooks.isRaceRestartLocked()).toBe(false);
  });

  it("unlocks input and starts the test at startAt", async () => {
    await startCountdown(Date.now() + 3000);
    expect(engine.startTest).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(3000);
    expect(Hooks.isRaceInputLocked()).toBe(false);
    expect(engine.startTest).toHaveBeenCalledTimes(1);
    expect(Store.countdown()).toBe(0);
  });

  it("ignores the countdown a reconnect re-sends", async () => {
    const startAt = Date.now() + 3000;
    await startCountdown(startAt);
    receive(countdown(startAt));
    await flush();
    expect(engine.restart).toHaveBeenCalledTimes(1);
  });

  it("only waits after a reload when the server says we finished", async () => {
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
    });
    const state = roomState({ phase: "racing" });
    const me = state.type === "room:state" ? state.players[0] : undefined;
    if (me !== undefined) me.finished = true;
    receive(state);
    receive(countdown());
    await flush();
    expect(engine.restart).not.toHaveBeenCalled();
    expect(Store.raceFinished()).toBe(true);
  });

  async function rejoinAt(
    wordIndex: number,
    charIndex: number,
    startAt = Date.now() - 5000,
  ): Promise<void> {
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
    });
    const state = roomState({ phase: "racing" });
    const me = state.type === "room:state" ? state.players[0] : undefined;
    if (me !== undefined) {
      me.progress = { wordIndex, charIndex, testMs: 4000, wpm: 50 };
    }
    receive(state);
    receive(countdown(startAt));
    await flush();
  }
  const startTestActivates = (): void => {
    engine.startTest.mockImplementation(() => {
      engine.testActive = true;
      return true;
    });
  };

  it("resumes a rejoined race at our server position on the race clock (MP-002)", async () => {
    startTestActivates();
    await rejoinAt(1, 2);

    expect(engine.startTest).toHaveBeenCalledTimes(1);
    const startedAt = engine.startTest.mock.calls[0]?.[0] ?? 0;
    expect(performance.now() - startedAt).toBeGreaterThanOrEqual(4900);
    // fast-forwarded through "the " and "qu"
    expect(engine.emulated.join("")).toBe("the qu");
    expect(Hooks.isRaceInputLocked()).toBe(false);

    // the engine still reports word 0 while catching up: never report lower
    await vi.advanceTimersByTimeAsync(300);
    expect(fakeClient.sent.map((m) => m.type)).not.toContain("race:progress");

    engine.wordIndex = 1;
    engine.input = "qui";
    await vi.advanceTimersByTimeAsync(150);
    const progress = fakeClient.sent.filter((m) => m.type === "race:progress");
    expect(progress.at(-1)).toMatchObject({ wordIndex: 1, charIndex: 3 });
    const testMs = (progress.at(-1) as { testMs: number }).testMs;
    expect(testMs).toBeGreaterThanOrEqual(5000);
  });

  it("keeps real typing locked out while the resume replays", async () => {
    startTestActivates();
    await rejoinAt(1, 2);
    expect(engine.lockedInCall).toEqual(engine.emulated.map(() => false));
    expect(engine.lockedAfterCall).toEqual(engine.emulated.map(() => true));
    expect(Hooks.isRaceInputLocked()).toBe(false);
  });

  it("clamps a resume position past the word's end (extra letters)", async () => {
    startTestActivates();
    await rejoinAt(1, 9);
    expect(engine.emulated.join("")).toBe("the quick");
    engine.wordIndex = 1;
    engine.input = "quick";
    await vi.advanceTimersByTimeAsync(150);
    expect(
      fakeClient.sent.filter((m) => m.type === "race:progress").at(-1),
    ).toMatchObject({ wordIndex: 1, charIndex: 5 });
  });

  it("doesn't replay when the race time already ran out on rejoin", async () => {
    // startTest's timer catch-up finished the test straight away
    await rejoinAt(1, 2);
    expect(engine.startTest).toHaveBeenCalledTimes(1);
    expect(engine.emulated).toEqual([]);
  });

  it("starts a race joined on time at word 0 without fast-forwarding", async () => {
    await startCountdown(Date.now() + 1000);
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.startTest).toHaveBeenCalledTimes(1);
    expect(engine.emulated).toEqual([]);
  });

  it("sends the finish without separators and restores config", async () => {
    await startCountdown(Date.now());
    await vi.advanceTimersByTimeAsync(0);
    const taken = Hooks.handleRaceFinish({
      wpm: 80,
      raw: 82,
      acc: 98,
      testMs: 4000,
      input: ["the ", "quick ", "fox"],
      keyCount: 15,
    });
    expect(taken).toBe(true);
    expect(fakeClient.sent.at(-1)).toEqual({
      type: "race:finish",
      wpm: 80,
      raw: 82,
      acc: 98,
      testMs: 4000,
      input: ["the", "quick", "fox"],
      keyCount: 15,
    });
    expect(Hooks.isRaceActive()).toBe(false);
    expect(engine.config).toMatchObject(USER_CONFIG);
    expect(engine.saveFull).toHaveBeenCalledTimes(1);
    expect(engine.navigate).toHaveBeenLastCalledWith({
      url: "/r/ABC234",
      options: { force: true },
    });
    expect(Store.raceFinished()).toBe(true);
  });

  function leaderboardWelcome(): ServerMessage {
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
        leaderboards: true,
      },
    };
  }

  async function finishWithLeaderboards(raceId: string): Promise<void> {
    receive(leaderboardWelcome());
    receive(roomState({ phase: "countdown" }));
    receive(countdown(Date.now(), raceId));
    await flush();
    await vi.advanceTimersByTimeAsync(0);
    Hooks.handleRaceFinish({
      wpm: 80,
      raw: 82,
      acc: 98,
      testMs: 4000,
      input: ["the"],
      keyCount: 3,
    });
  }

  it("sends race:finish and never leaderboard:consent", async () => {
    await finishWithLeaderboards("race-1");
    const finish = fakeClient.sent.find((m) => m.type === "race:finish");
    expect(finish).toMatchObject({ type: "race:finish", wpm: 80 });
    expect(finish).not.toHaveProperty("showOnLeaderboard");
    Race.submitLeaderboardConsent(true);
    vi.advanceTimersByTime(2000);
    Race.submitLeaderboardConsent(true);
    receive({ type: "race:results", results: [], raceId: "race-1" });
    vi.advanceTimersByTime(60_000);
    Race.submitLeaderboardConsent(false);
    Race.submitLeaderboardConsent(true);
    expect(fakeClient.sent.some((m) => m.type === "leaderboard:consent")).toBe(
      false,
    );
  });

  it("does not post when the next race starts without Submit", async () => {
    await finishWithLeaderboards("race-3");
    receive({ type: "race:results", results: [], raceId: "race-3" });
    vi.advanceTimersByTime(2000);
    Race.startRace();
    Race.rematch();
    receive(roomState({ phase: "lobby" }));
    receive(countdown(Date.now() + 20_000, "race-4"));
    await flush();
    Race.submitLeaderboardConsent(true);
    expect(fakeClient.sent.some((m) => m.type === "leaderboard:consent")).toBe(
      false,
    );
  });

  it("never sends leaderboard:consent on leave", async () => {
    await finishWithLeaderboards("race-2");
    vi.advanceTimersByTime(2000);
    Race.leaveRoom();
    expect(fakeClient.sent.some((m) => m.type === "leaderboard:consent")).toBe(
      false,
    );
    expect(
      fakeClient.sent.find((m) => m.type === "race:finish"),
    ).not.toHaveProperty("showOnLeaderboard");
  });

  it("stops a running test when results arrive first, so nothing is saved", async () => {
    await startCountdown(Date.now());
    engine.testActive = true;
    receive({ type: "race:results", results: [] });
    expect(engine.stop).toHaveBeenCalledTimes(1);
    expect(Hooks.isRaceActive()).toBe(false);
    expect(engine.config).toMatchObject(USER_CONFIG);
    expect(Store.race()).toBeUndefined();
  });

  it("swallows a result that was mid-calculation when the race ended", async () => {
    await startCountdown(Date.now());
    engine.resultCalculating = true;
    receive({ type: "race:results", results: [] });
    const finish = {
      wpm: 1,
      raw: 1,
      acc: 100,
      testMs: 1,
      input: [],
      keyCount: 0,
    };
    expect(Hooks.handleRaceFinish(finish)).toBe(true);
    expect(fakeClient.sent.map((m) => m.type)).not.toContain("race:finish");
    // only once: the next solo test is a normal test again
    expect(Hooks.handleRaceFinish(finish)).toBe(false);
  });

  it("aborts when the engine didn't load the race words", async () => {
    engine.firstWord = "solo";
    await startCountdown();
    expect(fakeClient.sent.at(-1)).toEqual({ type: "room:leave" });
    expect(Hooks.isRaceActive()).toBe(false);
    expect(Store.room()).toBeUndefined();
    expect(engine.config).toMatchObject(USER_CONFIG);
  });

  it("aborts for a language this client doesn't know", async () => {
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
    });
    receive(roomState({ phase: "countdown" }));
    const msg = countdown();
    if (msg.type === "race:countdown") msg.settings.language = "not_a_language";
    receive(msg);
    await flush();
    expect(fakeClient.sent.at(-1)).toEqual({ type: "room:leave" });
    expect(engine.config).toMatchObject(USER_CONFIG);
  });

  it("forgets the room when another tab takes the session over", async () => {
    await startCountdown();
    fakeClient.handlers?.onTerminated(4000);
    expect(Store.room()).toBeUndefined();
    expect(Hooks.isRaceActive()).toBe(false);
    expect(engine.config).toMatchObject(USER_CONFIG);
  });

  it("returns to the lobby on rematch", async () => {
    await startCountdown(Date.now());
    receive({ type: "race:results", results: [] });
    receive(roomState({ phase: "results" }));
    receive(roomState({ phase: "lobby" }));
    expect(Store.results()).toBeUndefined();
    expect(Store.race()).toBeUndefined();
  });

  it("regenerates the test after leaving mid-race on the test page", async () => {
    await startCountdown(Date.now());
    engine.restart.mockClear();
    Race.leaveRoom();
    await flush();
    expect(engine.restart).toHaveBeenCalledTimes(1);
    expect(Hooks.isRaceActive()).toBe(false);
  });

  it("restores a stale snapshot and rejoins on resume", async () => {
    await startCountdown();
    // simulate a reload: the snapshot and room code survive in sessionStorage
    const saved = {
      room: sessionStorage.getItem("puggie-mp-room"),
      config: sessionStorage.getItem("puggie-mp-saved-config"),
    };
    Race.leaveRoom();
    sessionStorage.setItem("puggie-mp-room", saved.room ?? "");
    sessionStorage.setItem("puggie-mp-saved-config", saved.config ?? "");
    engine.config["language"] = "english";
    fakeClient.sent = [];
    expect(Race.resumeSession()).toBe(true);
    expect(engine.config).toMatchObject(USER_CONFIG);
    expect(fakeClient.sent).toEqual([{ type: "room:join", code: "ABC234" }]);
    receive({ type: "error", code: "ROOM_IN_PROGRESS", message: "x" });
    expect(sessionStorage.getItem("puggie-mp-room")).toBeNull();
  });

  it("lets a pending discard expire", () => {
    Hooks.discardPendingRaceFinish();
    vi.advanceTimersByTime(11_000);
    expect(
      Hooks.handleRaceFinish({
        wpm: 1,
        raw: 1,
        acc: 100,
        testMs: 1,
        input: [],
        keyCount: 0,
      }),
    ).toBe(false);
  });

  it("asks the server for a new nickname", () => {
    fakeClient.sent = [];
    Race.rerollName();
    expect(fakeClient.sent).toEqual([{ type: "player:reroll" }]);
  });

  it("puts the lobby code in the host's URL on the race page", () => {
    engine.page = "race";
    window.history.replaceState(null, "", "/race");
    receive(roomState());
    expect(window.location.pathname).toBe("/r/ABC234");
    expect(engine.navigate).not.toHaveBeenCalled();
  });

  it("goes back to /race in the URL after leaving the lobby", () => {
    engine.page = "race";
    window.history.replaceState(null, "", "/r/ABC234");
    receive(roomState());
    Race.leaveRoom();
    expect(window.location.pathname).toBe("/race");
  });

  it("gives the lobby URL the meta of a direct /r/CODE load, and back", () => {
    const head = (): Record<string, string | null | undefined> => ({
      canonical: document.head
        .querySelector('link[rel="canonical"]')
        ?.getAttribute("href"),
      ogUrl: document.head
        .querySelector('meta[property="og:url"]')
        ?.getAttribute("content"),
      robots: document.head
        .querySelector('meta[name="robots"]')
        ?.getAttribute("content"),
    });
    document.head.innerHTML =
      '<link rel="canonical" href="https://puggietype.com/race"><meta property="og:url" content="https://puggietype.com/race">';
    engine.page = "race";
    window.history.replaceState(null, "", "/race");
    receive(roomState());
    expect(head()).toEqual({
      canonical: "https://puggietype.com/r/ABC234",
      ogUrl: "https://puggietype.com/r/ABC234",
      robots: "noindex, follow",
    });
    Race.leaveRoom();
    expect(window.location.pathname).toBe("/race");
    expect(head()).toEqual({
      canonical: "https://puggietype.com/race",
      ogUrl: "https://puggietype.com/race",
      robots: undefined,
    });
    document.head.innerHTML = "";
  });

  it("drops a dead invite code from the URL", () => {
    engine.page = "race";
    window.history.replaceState(null, "", "/r/ABCD2345");
    receive({ type: "error", code: "ROOM_NOT_FOUND", message: "x" });
    expect(window.location.pathname).toBe("/race");
  });

  it("sends the host's kick", () => {
    fakeClient.sent = [];
    Race.kickPlayer("p2");
    expect(fakeClient.sent).toEqual([{ type: "room:kick", playerId: "p2" }]);
  });

  it("takes a kicked player back to /race with a friendly message", async () => {
    await startCountdown(Date.now());
    receive({ type: "race:results", results: [] });
    engine.page = "race";
    notices.mockClear();
    engine.navigate.mockClear();
    receive({ type: "room:kicked" });
    expect(Store.room()).toBeUndefined();
    expect(Store.results()).toBeUndefined();
    expect(sessionStorage.getItem("puggie-mp-room")).toBeNull();
    expect(notices).toHaveBeenCalledWith(
      expect.stringContaining("removed you"),
    );
    expect(engine.navigate).toHaveBeenCalledWith({
      url: "/race",
      options: { force: true },
    });
  });

  it("leaves a lobby the server closed for idling", () => {
    engine.page = "race";
    window.history.replaceState(null, "", "/race");
    receive(roomState());
    notices.mockClear();
    receive({ type: "room:closed", reason: "idle" });
    expect(Store.room()).toBeUndefined();
    expect(window.location.pathname).toBe("/race");
    expect(notices).toHaveBeenCalledTimes(1);
  });

  it("leaves a kicked player's solo test alone off the race page", () => {
    receive(roomState());
    engine.navigate.mockClear();
    receive({ type: "room:kicked" });
    expect(Store.room()).toBeUndefined();
    expect(engine.navigate).not.toHaveBeenCalled();
  });

  it("never rewrites a URL the user is navigating to", () => {
    // left the race page: the URL changed, the page transition hasn't ended
    engine.page = "race";
    window.history.replaceState(null, "", "/settings");
    receive(roomState());
    expect(window.location.pathname).toBe("/settings");
  });
});

describe("mode switch between races", () => {
  type RaceSettings = Extract<
    ServerMessage,
    { type: "race:countdown" }
  >["settings"];
  const TIME_15: RaceSettings = {
    mode: "time",
    mode2: 15,
    punctuation: false,
    numbers: false,
    language: "english",
  };
  const WORDS_10: RaceSettings = { ...TIME_15, mode: "words", mode2: 10 };
  const TIME_30: RaceSettings = { ...TIME_15, mode2: 30 };
  const WORDS_25: RaceSettings = { ...TIME_15, mode: "words", mode2: 25 };
  const OPP = "opp";
  let startAt = 0;

  /** room:state for us (host) and one opponent */
  function state(
    phase: RoomState["phase"],
    settings: RaceSettings,
    finished = false,
  ): ServerMessage {
    const base = roomState({ phase, settings });
    const first = base.type === "room:state" ? base.players[0] : undefined;
    if (base.type !== "room:state" || first === undefined) return base;
    const me = { ...first, finished };
    const opp = { ...me, id: OPP, name: "opp", color: "opp2" as const };
    return { ...base, players: [me, opp] };
  }

  /** one race on `settings`, ended its mode's way. `stale`: the countdown
   * lands while we still hold the last race's results snapshot (the order
   * an older server used, and a start straight from results) */
  async function race(settings: RaceSettings, stale = false): Promise<void> {
    startAt = Date.now() + 1000;
    if (!stale) receive(state("countdown", settings));
    receive({
      type: "race:countdown",
      startAt,
      words: WORDS,
      settings,
    });
    if (stale) receive(state("countdown", settings));
    await flush();
    // this race's mode, not the last one's
    expect(Store.race()?.settings).toEqual(settings);
    expect(Store.raceFinished()).toBe(false);
    expect(engine.config["mode"]).toBe(settings.mode);
    expect(engine.config[settings.mode]).toBe(settings.mode2);
    await vi.advanceTimersByTimeAsync(1000);
    expect(engine.startTest).toHaveBeenCalledTimes(1);
    expect(Hooks.isRaceActive()).toBe(true);
    engine.testActive = true;

    if (settings.mode === "words") {
      // words: typing the last word ends the race for us at once, the
      // others still racing. Our result goes out and we wait on the race page.
      const sent = fakeClient.sent.length;
      expect(Hooks.handleRaceFinish(finishData())).toBe(true);
      expect(fakeClient.sent.slice(sent).map((m) => m.type)).toContain(
        "race:finish",
      );
      expect(Store.raceFinished()).toBe(true);
      expect(Store.race()?.settings.mode).toBe("words");
      expect(Store.results()).toBeUndefined();
      expect(engine.navigate).toHaveBeenLastCalledWith({
        url: "/r/ABC234",
        options: { force: true },
      });
    } else {
      // time: the clock runs out for everyone; no early finish while it runs
      await vi.advanceTimersByTimeAsync(settings.mode2 * 1000 - 1);
      expect(Store.raceFinished()).toBe(false);
      expect(Hooks.isRaceActive()).toBe(true);
      expect(engine.config["mode"]).toBe("time");
      expect(Hooks.handleRaceFinish(finishData())).toBe(true);
      expect(Store.raceFinished()).toBe(true);
    }
    engine.testActive = false;
    receive({ type: "race:results", results: [] });
    receive(state("results", settings, true));
    // our own config is back between races
    expect(engine.config).toMatchObject(USER_CONFIG);
    expect(Hooks.isRaceActive()).toBe(false);
  }

  function finishData(): Parameters<typeof Hooks.handleRaceFinish>[0] {
    return {
      wpm: 60,
      raw: 60,
      acc: 100,
      testMs: 3000,
      input: [...WORDS],
      keyCount: 13,
    };
  }

  /** host back in the lobby with new settings */
  function switchTo(settings: RaceSettings): void {
    receive(state("lobby", settings));
    expect(Store.results()).toBeUndefined();
    expect(Store.race()).toBeUndefined();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    // past any discard window an earlier test left armed
    vi.setSystemTime(Date.now() + 60_000);
    sessionStorage.clear();
    AgeGate.confirmAge();
    Object.assign(engine.config, structuredClone(USER_CONFIG));
    engine.testActive = false;
    engine.resultCalculating = false;
    engine.firstWord = WORDS[0];
    engine.page = "test";
    engine.restart.mockClear();
    engine.startTest.mockReset();
    engine.startTest.mockImplementation(() => true);
    engine.navigate.mockClear();
    fakeClient.sent = [];
    receive({
      type: "welcome",
      playerId: "me",
      sessionToken: "t",
      name: "ZippyPug42",
      protocol: 1,
    });
    receive(state("lobby", TIME_15));
  });
  afterEach(() => {
    Race.leaveRoom();
    vi.useRealTimers();
  });

  it("timed -> words: the words race ends the words way", async () => {
    await race(TIME_15);
    switchTo(WORDS_10);
    engine.startTest.mockClear();
    await race(WORDS_10);
  });

  it("words -> timed: the timed race ends the timed way", async () => {
    switchTo(WORDS_10);
    await race(WORDS_10);
    switchTo(TIME_15);
    engine.startTest.mockClear();
    await race(TIME_15);
  });

  it("repeated switches in one room: every race uses its own mode", async () => {
    for (const settings of [TIME_15, WORDS_10, TIME_30, WORDS_25, WORDS_10]) {
      switchTo(settings);
      engine.startTest.mockClear();
      await race(settings);
    }
  });

  it("a countdown arriving before the new race's room:state still races (no stale 'finished')", async () => {
    await race(TIME_15);
    // straight from results: we still hold the last race's snapshot, where
    // we finished. That must not read as "reloaded after finishing".
    engine.startTest.mockClear();
    await race(WORDS_10, true);
    engine.startTest.mockClear();
    await race(TIME_30, true);
  });

  it("a reload after finishing this race still just waits", async () => {
    switchTo(WORDS_10);
    receive(state("racing", WORDS_10, true));
    receive({
      type: "race:countdown",
      startAt: Date.now() - 1000,
      words: WORDS,
      settings: WORDS_10,
    });
    await flush();
    expect(engine.restart).not.toHaveBeenCalled();
    expect(Store.raceFinished()).toBe(true);
  });
});

describe("open rooms", () => {
  const welcome = (openRooms: boolean): ServerMessage => ({
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
    features: {
      characterSelect: false,
      openRooms,
      quickMatch: false,
      report: false,
    },
  });
  const listed = {
    code: "ABCD2345",
    settings: {
      mode: "time",
      mode2: 30,
      punctuation: false,
      numbers: false,
      language: "english",
    },
    humans: 3,
    bots: 0,
    maxPlayers: 8,
    phase: "lobby",
    createdAgo: "lt1m",
  } as const;
  const roomsSent = (): string[] =>
    fakeClient.sent
      .map((m) => m.type)
      .filter((t) => t.startsWith("rooms:") || t === "room:setOpen");

  beforeEach(() => {
    Race.unwatchOpenRooms();
    clientFlags.clear();
    fakeClient.sent = [];
    fakeClient.connects = 0;
    fakeClient.connected = true;
    receive(welcome(false));
  });
  afterEach(() => {
    Race.unwatchOpenRooms();
    clientFlags.clear();
  });

  it("client flag off: no socket, no rooms:list, even if the server has them", () => {
    receive(welcome(true));
    Race.watchOpenRooms();
    expect(fakeClient.connects).toBe(0);
    expect(roomsSent()).toEqual([]);
    expect(Store.openRoomsOn()).toBe(false);
    Race.setRoomOpen(true);
    expect(roomsSent()).toEqual([]);
  });

  it("server flag off: connects but never asks for rooms:list", () => {
    clientFlags.add("openRooms");
    Race.watchOpenRooms();
    expect(fakeClient.connects).toBe(1);
    expect(roomsSent()).toEqual([]);
    expect(Store.openRoomsOn()).toBe(false);
  });

  it("subscribes after welcome, stores the list, unsubscribes on leave", () => {
    clientFlags.add("openRooms");
    fakeClient.connected = false;
    Race.watchOpenRooms();
    expect(roomsSent()).toEqual([]);
    fakeClient.connected = true;
    receive(welcome(true));
    expect(roomsSent()).toEqual(["rooms:list"]);

    receive({ type: "rooms:list", rooms: [listed], racing: 4 });
    expect(Store.openRooms()).toEqual({ rooms: [listed], racing: 4 });

    Race.unwatchOpenRooms();
    expect(roomsSent()).toEqual(["rooms:list", "rooms:unsubscribe"]);
    expect(Store.openRooms()).toBeUndefined();
    // pushes after unsubscribing are ignored
    receive({ type: "rooms:list", rooms: [listed], racing: 4 });
    expect(Store.openRooms()).toBeUndefined();
  });

  it("resubscribes on a new socket (reconnect)", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.watchOpenRooms();
    Race.watchOpenRooms();
    expect(roomsSent()).toEqual(["rooms:list"]);
    receive(welcome(true));
    expect(roomsSent()).toEqual(["rooms:list", "rooms:list"]);
  });

  it("strips anything but counts and settings from list entries", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.watchOpenRooms();
    receive({
      type: "rooms:list",
      rooms: [
        { ...listed, hostName: "ZippyPug42", players: [{ name: "x" }] },
        { ...listed, code: "bad" },
      ],
      racing: 0,
    } as unknown as ServerMessage);
    expect(Store.openRooms()?.rooms).toEqual([listed]);
    expect(JSON.stringify(Store.openRooms())).not.toContain("ZippyPug42");
  });

  it("host sends room:setOpen with both flags on", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.setRoomOpen(true);
    expect(fakeClient.sent).toContainEqual({
      type: "room:setOpen",
      open: true,
    });
  });

  const setOpenSent = (): ClientMessage[] =>
    fakeClient.sent.filter((m) => m.type === "room:setOpen");

  it("keeps the server's maxPlayers on the room (16-player private rooms)", () => {
    receive(welcome(true));
    Race.createRoom();
    receive(roomState({ maxPlayers: 16 }));
    expect(Store.room()?.maxPlayers).toBe(16);
    receive(roomState());
    expect(Store.room()?.maxPlayers).toBeUndefined();
    Race.leaveRoom();
  });

  it("create open: lists the room on the first room:state as host", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.createRoom(undefined, { open: true });
    expect(fakeClient.sent).toContainEqual({
      type: "room:create",
      settings: undefined,
    });
    expect(setOpenSent()).toEqual([]);
    receive(roomState());
    expect(setOpenSent()).toEqual([{ type: "room:setOpen", open: true }]);
    // only once: later snapshots (or the host unlisting) don't re-open it
    receive(roomState({ settingsVersion: 2 }));
    receive(roomState({ open: true }));
    receive(roomState({ open: false }));
    expect(setOpenSent()).toHaveLength(1);
    Race.leaveRoom();
  });

  it("create private (default): never sends room:setOpen", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.createRoom();
    receive(roomState());
    Race.createRoom(undefined, { open: false });
    receive(roomState());
    expect(setOpenSent()).toEqual([]);
    Race.leaveRoom();
  });

  it("create open with open rooms off: stays private", () => {
    receive(welcome(true));
    Race.createRoom(undefined, { open: true });
    receive(roomState());
    expect(setOpenSent()).toEqual([]);
    Race.leaveRoom();
  });

  it("create open: not as a joiner, and not after a failed create", () => {
    clientFlags.add("openRooms");
    receive(welcome(true));
    Race.createRoom(undefined, { open: true });
    receive({ type: "error", code: "RATE_LIMITED", message: "slow down" });
    receive(roomState());
    expect(setOpenSent()).toEqual([]);
    Race.leaveRoom();

    Race.createRoom(undefined, { open: true });
    Race.joinRoom("ABC234");
    receive(roomState());
    expect(setOpenSent()).toEqual([]);
    Race.leaveRoom();

    // someone else's room: wait for our own
    Race.createRoom(undefined, { open: true });
    receive(roomState({ hostId: "other" }));
    expect(setOpenSent()).toEqual([]);
    receive(roomState());
    expect(setOpenSent()).toHaveLength(1);
    Race.leaveRoom();
  });

  it("defaults open, quickMatch and isBot for servers that don't send them", () => {
    const legacy = roomState() as unknown as Record<string, unknown>;
    delete legacy["open"];
    delete legacy["quickMatch"];
    for (const p of legacy["players"] as Record<string, unknown>[]) {
      delete p["isBot"];
    }
    receive(legacy as unknown as ServerMessage);
    expect(Store.room()?.open).toBe(false);
    expect(Store.room()?.quickMatch).toBe(false);
    expect(Store.room()?.players[0]?.isBot).toBe(false);
    Race.leaveRoom();
  });
});

describe("quick match", () => {
  const welcome = (quickMatch: boolean): ServerMessage => ({
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
    features: {
      characterSelect: false,
      openRooms: false,
      quickMatch,
      report: false,
    },
  });
  const queueSent = (): ClientMessage[] =>
    fakeClient.sent.filter((m) => m.type.startsWith("queue:"));

  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    AgeGate.confirmAge();
    clientFlags.clear();
    fakeClient.sent = [];
    fakeClient.connected = true;
    notices.mockClear();
    receive(welcome(false));
  });
  afterEach(() => {
    Race.leaveQueue();
    Race.leaveRoom();
    clientFlags.clear();
    vi.useRealTimers();
  });

  it("client flag off: never queues, even if the server has Quick Match", () => {
    receive(welcome(true));
    expect(Store.quickMatchOn()).toBe(false);
    Race.joinQueue(60);
    Race.leaveQueue();
    expect(queueSent()).toEqual([]);
    expect(Store.queue()).toBeUndefined();
  });

  it("server flag off: never queues", () => {
    clientFlags.add("quickMatch");
    expect(Store.quickMatchOn()).toBe(false);
    Race.joinQueue(60);
    expect(queueSent()).toEqual([]);
  });

  it("joins with the claimed pace, or none", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    Race.joinQueue(73);
    const clientId = getClientId();
    expect(clientId).toMatch(UUID_V4);
    expect(queueSent()).toEqual([
      { type: "queue:join", claimedWpm: 73, clientId },
    ]);
    expect(Store.queue()?.phase).toBe("joining");
    // a second click while queued doesn't send again
    Race.joinQueue(80);
    expect(queueSent()).toHaveLength(1);
    Race.leaveQueue();
    Race.joinQueue();
    expect(queueSent().at(-1)).toEqual({ type: "queue:join", clientId });
  });

  it("QM-009: two first-use tabs clicking together send the same clientId", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    localStorage.clear();
    __resetClientIdForTests();
    // nothing is stored before a click
    expect(localStorage.getItem("puggie-mp-client-id")).toBeNull();

    // tab 1 clicks: findMatch mints synchronously, before awaiting the pace
    const tab1 = getClientId();
    // tab 2 clicked at the same moment, also saw no id, and wrote last
    const tab2 = "bbbbbbbb-bbbb-4bbb-9bbb-bbbbbbbbbbbb";
    expect(tab1).not.toBe(tab2);
    localStorage.setItem("puggie-mp-client-id", tab2);

    // tab 1's pace resolves: joinQueue re-reads storage and adopts the last writer
    Race.joinQueue(60);
    expect(queueSent().at(-1)).toEqual({
      type: "queue:join",
      claimedWpm: 60,
      clientId: tab2,
    });
    Race.leaveQueue();
    // tab 2 joins with the same id
    Race.joinQueue(70);
    expect(queueSent().at(-1)).toEqual({
      type: "queue:join",
      claimedWpm: 70,
      clientId: tab2,
    });
    localStorage.clear();
  });

  it("QM-009: joinQueue sends the agreed id", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    const locked = "cccccccc-cccc-4ccc-accc-cccccccccccc";
    localStorage.setItem(
      "puggie-mp-client-id",
      "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
    );
    Race.joinQueue(55, locked);
    expect(queueSent().at(-1)).toEqual({
      type: "queue:join",
      claimedWpm: 55,
      clientId: locked,
    });
    localStorage.clear();
  });

  it("QM-009: an invalid agreed id falls back to the stored id", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    const stored = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
    localStorage.setItem("puggie-mp-client-id", stored);
    Race.joinQueue(undefined, "nope");
    expect(queueSent().at(-1)).toEqual({
      type: "queue:join",
      clientId: stored,
    });
    localStorage.clear();
  });

  it("QM-009: a malformed stored id is not adopted at join", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    localStorage.clear();
    __resetClientIdForTests();
    localStorage.setItem("puggie-mp-client-id", "not-a-uuid");
    Race.joinQueue();
    const sent = queueSent().at(-1) as { clientId?: string };
    expect(sent.clientId).toMatch(UUID_V4);
    expect(localStorage.getItem("puggie-mp-client-id")).toBe(sent.clientId);
    localStorage.clear();
  });

  it("tracks queue:status, cancels with queue:leave", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    Race.joinQueue();
    receive({
      type: "queue:status",
      band: "40–60 wpm",
      widenedTo: "20–80 wpm",
      waitedMs: 6000,
    });
    expect(Store.queue()).toMatchObject({
      phase: "queued",
      band: "40–60 wpm",
      widenedTo: "20–80 wpm",
    });
    Race.leaveQueue();
    expect(queueSent().at(-1)).toEqual({ type: "queue:leave" });
    expect(Store.queue()).toBeUndefined();
    // a status that crossed the leave doesn't requeue us
    receive({
      type: "queue:status",
      band: "40–60 wpm",
      widenedTo: "20–80 wpm",
      waitedMs: 7000,
    });
    expect(Store.queue()).toBeUndefined();
  });

  it("queue:matched hands over to the normal room / countdown flow", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    Race.joinQueue(50);
    receive({ type: "queue:matched", code: "ABC234" });
    expect(Store.queue()).toBeUndefined();
    receive(roomState({ phase: "countdown", open: true }));
    expect(Store.room()?.code).toBe("ABC234");
    expect(sessionStorage.getItem("puggie-mp-room")).toBe("ABC234");
  });

  it("timeout and join errors end the wait with a notice", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    Race.joinQueue();
    receive({ type: "queue:left", reason: "timeout" });
    expect(Store.queue()).toBeUndefined();
    expect(notices).toHaveBeenCalledWith("No match found. Try again in a bit.");

    Race.joinQueue();
    receive({ type: "error", code: "RATE_LIMITED", message: "slow down" });
    expect(Store.queue()).toBeUndefined();
  });

  it("a new socket while queued drops the stale queue entry", () => {
    clientFlags.add("quickMatch");
    receive(welcome(true));
    Race.joinQueue();
    // still joining: the buffered join goes out on this socket
    receive(welcome(true));
    expect(Store.queue()?.phase).toBe("joining");
    receive({
      type: "queue:status",
      band: "40–60 wpm",
      widenedTo: "40–60 wpm",
      waitedMs: 0,
    });
    receive(welcome(true));
    expect(Store.queue()).toBeUndefined();
  });
});

describe("player reports", () => {
  const welcome = (report: boolean): ServerMessage => ({
    type: "welcome",
    playerId: "me",
    sessionToken: "t",
    name: "ZippyPug42",
    protocol: 1,
    features: {
      characterSelect: false,
      openRooms: false,
      quickMatch: false,
      report,
    },
  });
  const player = (id: string, isBot = false): RoomState["players"][number] => ({
    id,
    name: isBot ? "Pug Bot · ~80 wpm" : id,
    isBot,
    color: "opp2",
    ready: false,
    inLobby: false,
    connected: true,
    character: "puggie",
    progress: { wordIndex: 0, charIndex: 0, testMs: 0, wpm: 0 },
    finished: false,
  });
  const reportsSent = (): ClientMessage[] =>
    fakeClient.sent.filter((m) => m.type === "report:player");

  beforeEach(() => {
    clientFlags.clear();
    fakeClient.sent = [];
    receive(welcome(false));
    const base = roomState() as Extract<ServerMessage, { type: "room:state" }>;
    receive({
      ...base,
      players: [...base.players, player("them"), player("bot1", true)],
    });
  });
  afterEach(() => {
    Race.leaveRoom();
    clientFlags.clear();
  });

  it("sends nothing with either flag off", () => {
    receive(welcome(true));
    Race.reportPlayer("them", "cheating");
    clientFlags.add("report");
    receive(welcome(false));
    Race.reportPlayer("them", "cheating");
    expect(reportsSent()).toEqual([]);
    expect(Store.reportOn()).toBe(false);
  });

  it("sends a preset reason only, and marks it received", () => {
    clientFlags.add("report");
    receive(welcome(true));
    Race.reportPlayer("them", "afk");
    expect(reportsSent()).toEqual([
      { type: "report:player", playerId: "them", reason: "afk" },
    ]);
    expect(Object.keys(reportsSent()[0] ?? {}).sort()).toEqual([
      "playerId",
      "reason",
      "type",
    ]);
    expect(Store.reports().get("them")).toBe("sending");
    receive({ type: "report:received" });
    expect(Store.reports().get("them")).toBe("received");
    // once per player
    Race.reportPlayer("them", "name");
    expect(reportsSent()).toHaveLength(1);
  });

  it("never reports ourselves, bots or strangers", () => {
    clientFlags.add("report");
    receive(welcome(true));
    Race.reportPlayer("me", "cheating");
    Race.reportPlayer("bot1", "cheating");
    Race.reportPlayer("nobody", "cheating");
    expect(reportsSent()).toEqual([]);
  });

  it("a refused report can be retried; already reported counts as done", () => {
    clientFlags.add("report");
    receive(welcome(true));
    Race.reportPlayer("them", "other");
    receive({ type: "error", code: "RATE_LIMITED", message: "slow down" });
    expect(Store.reports().has("them")).toBe(false);
    Race.reportPlayer("them", "other");
    receive({ type: "error", code: "ALREADY_REPORTED", message: "already" });
    expect(Store.reports().get("them")).toBe("received");
  });
});
