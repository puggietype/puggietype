import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ACCESSORY_KEY } from "../../src/ts/accessories/storage";
import { confirmAge } from "../../src/ts/multiplayer/age-gate";
import { MultiplayerClient } from "../../src/ts/multiplayer/client";
import { KIDS_FLOW_KEY } from "../../src/ts/multiplayer/leaderboards";
import { setServerFeatures } from "../../src/ts/multiplayer/store";
import {
  CLOSE_UPGRADE_REQUIRED,
  PROTOCOL_VERSION,
  type ServerMessage,
} from "../../src/ts/multiplayer/protocol";

class FakeSocket {
  static OPEN = 1;
  static instances: FakeSocket[] = [];
  readyState = 0;
  sent: Record<string, unknown>[] = [];
  private listeners = new Map<string, ((e: unknown) => void)[]>();
  readonly url: string;
  constructor(url: string) {
    this.url = url;
    FakeSocket.instances.push(this);
  }
  addEventListener(type: string, fn: (e: unknown) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), fn]);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }
  close(): void {
    this.readyState = 3;
  }
  emit(type: string, event: unknown = {}): void {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }
  open(): void {
    this.readyState = 1;
    this.emit("open");
  }
  receive(msg: ServerMessage): void {
    this.emit("message", { data: JSON.stringify(msg) });
  }
  serverClose(code: number): void {
    this.readyState = 3;
    this.emit("close", { code });
  }
  types(): unknown[] {
    return this.sent.map((m) => m["type"]);
  }
}

function lastSocket(): FakeSocket {
  const socket = FakeSocket.instances[FakeSocket.instances.length - 1];
  if (socket === undefined) throw new Error("no socket");
  return socket;
}

function setup(): {
  client: MultiplayerClient;
  messages: ServerMessage[];
  statuses: string[];
  terminated: number[];
} {
  const messages: ServerMessage[] = [];
  const statuses: string[] = [];
  const terminated: number[] = [];
  const client = new MultiplayerClient({
    onMessage: (m) => messages.push(m),
    onStatus: (s) => statuses.push(s),
    onTerminated: (c) => terminated.push(c),
  });
  return { client, messages, statuses, terminated };
}

const welcome: ServerMessage = {
  type: "welcome",
  playerId: "p1",
  sessionToken: "secret",
  name: "ZippyPug42",
  protocol: 1,
};

describe("MultiplayerClient", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    sessionStorage.clear();
    localStorage.clear();
    confirmAge();
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.useFakeTimers();
    // Out of season: hello carries no accessory
    vi.setSystemTime(new Date(2026, 5, 15));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("sends the saved accessory on hello only in season", () => {
    localStorage.setItem(ACCESSORY_KEY, "top-hat");
    const { client } = setup();
    client.connect();
    lastSocket().open();
    expect(lastSocket().sent.at(-1)).not.toHaveProperty("accessory");
    client.close();
    vi.setSystemTime(new Date(2026, 11, 24));
    client.connect();
    lastSocket().open();
    expect(lastSocket().sent.at(-1)).toMatchObject({
      type: "hello",
      accessory: "top-hat",
    });
    client.close();
  });

  it("pings five times, then says hello, on open", () => {
    const { client } = setup();
    client.connect();
    lastSocket().open();
    expect(lastSocket().types()).toEqual([
      "ping",
      "ping",
      "ping",
      "ping",
      "ping",
      "hello",
    ]);
    expect(lastSocket().sent[5]).toEqual({
      type: "hello",
      ageConfirmed: true,
      protocol: PROTOCOL_VERSION,
      engine: "TESTING",
      platform: "web",
      character: "puggie",
    });
  });

  it("never opens a socket before the age is confirmed", async () => {
    localStorage.clear();
    vi.resetModules();
    const { MultiplayerClient: FreshClient } =
      await import("../../src/ts/multiplayer/client");
    const client = new FreshClient({
      onMessage: () => undefined,
      onStatus: () => undefined,
      onTerminated: () => undefined,
    });
    client.connect();
    client.send({ type: "room:create" });
    expect(FakeSocket.instances).toHaveLength(0);
  });

  it("queues messages until welcome, keeping the latest per type", () => {
    const { client } = setup();
    client.connect();
    client.send({ type: "player:ready", ready: true });
    client.send({ type: "room:join", code: "ABC234" });
    client.send({ type: "player:ready", ready: false });
    const socket = lastSocket();
    socket.open();
    socket.receive(welcome);
    expect(socket.sent.slice(6)).toEqual([
      { type: "room:join", code: "ABC234" },
      { type: "player:ready", ready: false },
    ]);
  });

  it("never queues progress", () => {
    const { client } = setup();
    client.connect();
    client.send({
      type: "race:progress",
      wordIndex: 1,
      charIndex: 0,
      testMs: 100,
      wpm: 50,
      errors: 0,
    });
    const socket = lastSocket();
    socket.open();
    socket.receive(welcome);
    expect(socket.types()).not.toContain("race:progress");
  });

  it("reconnects with the stored session after a drop", () => {
    const { client, statuses } = setup();
    client.connect();
    lastSocket().open();
    lastSocket().receive(welcome);
    lastSocket().serverClose(1006);
    expect(statuses.at(-1)).toBe("reconnecting");
    vi.advanceTimersByTime(600);
    expect(FakeSocket.instances).toHaveLength(2);
    lastSocket().open();
    expect(lastSocket().sent.at(-1)).toEqual({
      type: "hello",
      playerId: "p1",
      sessionToken: "secret",
      ageConfirmed: true,
      protocol: PROTOCOL_VERSION,
      engine: "TESTING",
      platform: "web",
      character: "puggie",
    });
  });

  it("stops for good when another tab takes over", () => {
    const { client, terminated } = setup();
    client.connect();
    lastSocket().open();
    lastSocket().receive(welcome);
    lastSocket().serverClose(4000);
    vi.advanceTimersByTime(10_000);
    expect(terminated).toEqual([4000]);
    expect(FakeSocket.instances).toHaveLength(1);
  });

  it("estimates the server clock from pongs", () => {
    vi.setSystemTime(1000);
    const { client } = setup();
    client.connect();
    const socket = lastSocket();
    socket.open();
    vi.setSystemTime(1040);
    for (const ping of socket.sent.filter((m) => m["type"] === "ping")) {
      // server is 5000 ms ahead, stamped mid-trip
      socket.receive({
        type: "pong",
        t: ping["t"] as number,
        serverNow: 6020,
      });
    }
    expect(client.serverNow()).toBe(Date.now() + 5000);
  });

  it("sends kidsGuide on the first hello and reconnects regardless of leaderboards (R2)", () => {
    sessionStorage.setItem(KIDS_FLOW_KEY, "1");
    try {
      // First hello before welcome (serverFeatures is undefined, leaderboardsOn() is false)
      const { client } = setup();
      client.connect();
      lastSocket().open();
      expect(lastSocket().sent.at(-1)).toEqual({
        type: "hello",
        ageConfirmed: true,
        protocol: PROTOCOL_VERSION,
        engine: "TESTING",
        platform: "web",
        character: "puggie",
        kidsGuide: true,
      });
      client.close();
      // Even when server features report leaderboards: false, reconnect still sends kidsGuide
      setServerFeatures({
        characterSelect: false,
        openRooms: false,
        quickMatch: false,
        report: false,
        leaderboards: false,
      });
      client.connect();
      lastSocket().open();
      expect(lastSocket().sent.at(-1)).toMatchObject({
        type: "hello",
        kidsGuide: true,
      });
      client.close();
      // Non-kids session omits kidsGuide
      sessionStorage.removeItem(KIDS_FLOW_KEY);
      client.connect();
      lastSocket().open();
      expect(lastSocket().sent.at(-1)).not.toHaveProperty("kidsGuide");
    } finally {
      sessionStorage.removeItem(KIDS_FLOW_KEY);
      setServerFeatures(undefined);
    }
  });
});

describe("MultiplayerClient protocol versioning", () => {
  beforeEach(() => {
    FakeSocket.instances = [];
    sessionStorage.clear();
    localStorage.clear();
    confirmAge();
    vi.stubGlobal("WebSocket", FakeSocket);
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("upgrade_required then close 4003 terminates without reconnecting", () => {
    const { client, terminated, messages } = setup();
    client.connect();
    const socket = lastSocket();
    socket.open();
    socket.receive({
      type: "upgrade_required",
      clientProtocol: 0,
      minProtocol: 1,
      maxProtocol: 1,
      reason: "client_too_old",
      message: "update",
    });
    socket.serverClose(CLOSE_UPGRADE_REQUIRED);
    expect(terminated).toEqual([CLOSE_UPGRADE_REQUIRED]);
    expect(messages).toEqual([]);
    vi.advanceTimersByTime(10_000);
    expect(FakeSocket.instances).toHaveLength(1);
    // a later connect does not open a socket with this build
    client.connect();
    expect(FakeSocket.instances).toHaveLength(1);
    expect(terminated).toEqual([
      CLOSE_UPGRADE_REQUIRED,
      CLOSE_UPGRADE_REQUIRED,
    ]);
  });

  it("an unsupported welcome.protocol is treated as upgrade required", () => {
    const { client, terminated, statuses, messages } = setup();
    client.connect();
    client.send({ type: "room:create" });
    const socket = lastSocket();
    socket.open();
    socket.receive({ ...welcome, protocol: PROTOCOL_VERSION + 1 });
    expect(terminated).toEqual([CLOSE_UPGRADE_REQUIRED]);
    expect(statuses[statuses.length - 1]).toBe("idle");
    expect(messages).toEqual([]);
    expect(socket.types()).not.toContain("room:create");
    expect(sessionStorage.length).toBe(0);
  });

  it("a supported welcome.protocol connects normally", () => {
    const { client, terminated, statuses } = setup();
    client.connect();
    lastSocket().open();
    lastSocket().receive(welcome);
    expect(terminated).toEqual([]);
    expect(statuses).toContain("open");
  });
});
