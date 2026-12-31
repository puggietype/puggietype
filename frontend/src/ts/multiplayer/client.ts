import { getActiveSeason } from "../accessories/seasons";
import { loadAccessory } from "../accessories/storage";
import { isAgeConfirmed } from "./age-gate";
import { computeClockOffset, type ClockSample } from "./clock";
import { CONFIGURED_WS_URL } from "./flags";
import { leaderboardSubmitBlocked } from "./leaderboards";
import type { ConnectionStatus } from "./store";
import { isFlagEnabled } from "./feature-flags";
import { wsUrl } from "./helpers";
import {
  CLOSE_UPGRADE_REQUIRED,
  isServerProtocolSupported,
  PROTOCOL_VERSION,
  type ClientMessage,
  type ServerMessage,
} from "./protocol";
import { envConfig } from "virtual:env-config";
import { getPlatformName } from "../platform";
import { loadCharacter } from "./character-storage";

const SESSION_KEY = "puggie-mp-session";
const PING_SAMPLES = 5;
const RECONNECT_DELAYS = [500, 1000, 2000, 4000];
/** close codes after which reconnecting would be wrong */
const NO_RECONNECT_CODES = new Set([4000, 4002, CLOSE_UPGRADE_REQUIRED]);

export type { ConnectionStatus };

type Session = { playerId: string; sessionToken: string };

type Handlers = {
  onMessage: (msg: ServerMessage) => void;
  onStatus: (status: ConnectionStatus) => void;
  /** the server ended the session for good (replaced by another tab, full, upgrade required) */
  onTerminated: (code: number) => void;
};

function loadSession(): Session | undefined {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (raw === null) return undefined;
    const parsed = JSON.parse(raw) as Partial<Session>;
    if (
      typeof parsed.playerId === "string" &&
      typeof parsed.sessionToken === "string"
    ) {
      return { playerId: parsed.playerId, sessionToken: parsed.sessionToken };
    }
  } catch {
    // ignore corrupt storage
  }
  return undefined;
}

function saveSession(session: Session): void {
  sessionStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

/** session from the last welcome, used to attach a nickname to a score */
export function readStoredSession(): Session | undefined {
  return loadSession();
}

/**
 * One WebSocket to /ws: clock sync, hello (with the stored session for
 * reconnects), and automatic reconnect with backoff.
 */
export class MultiplayerClient {
  private ws: WebSocket | undefined;
  private offset = 0;
  private samples: ClockSample[] = [];
  private pingSentAt = new Map<number, number>();
  private reconnectAttempt = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  private closedByUser = false;
  private queue: ClientMessage[] = [];
  private helloDone = false;
  /** set by upgrade_required or an unsupported welcome.protocol; blocks reconnects */
  private upgradeRequired = false;
  private readonly handlers: Handlers;

  constructor(handlers: Handlers) {
    this.handlers = handlers;
  }

  get connected(): boolean {
    return this.helloDone && this.ws?.readyState === WebSocket.OPEN;
  }

  /** server epoch ms */
  serverNow(): number {
    return Date.now() + this.offset;
  }

  /** no-op until the user passed the age gate: no socket before that */
  connect(): void {
    if (!isAgeConfirmed()) return;
    if (this.upgradeRequired) {
      this.handlers.onTerminated(CLOSE_UPGRADE_REQUIRED);
      return;
    }
    this.closedByUser = false;
    if (this.ws !== undefined) return;
    this.open("connecting");
  }

  /**
   * Sent now, or queued until the hello round trip is done. Progress is never
   * queued (stale and rate limited), and only the latest of each type is kept.
   */
  send(msg: ClientMessage): void {
    if (this.connected) {
      this.sendNow(msg);
      return;
    }
    if (msg.type === "race:progress") return;
    this.queue = [...this.queue.filter((q) => q.type !== msg.type), msg];
  }

  close(): void {
    this.closedByUser = true;
    clearTimeout(this.reconnectTimer);
    this.queue = [];
    this.ws?.close(1000);
    this.ws = undefined;
    this.helloDone = false;
    this.handlers.onStatus("idle");
  }

  private helloMessage(): ClientMessage {
    const session = loadSession();
    // only reachable after the age gate (see connect)
    return {
      type: "hello",
      ...session,
      ageConfirmed: true,
      protocol: PROTOCOL_VERSION,
      engine: envConfig.clientVersion.slice(0, 64),
      platform: getPlatformName(),
      ...(isFlagEnabled("characterSelect")
        ? { character: loadCharacter() }
        : {}),
      // same gate as store.accessoriesOn (client doesn't import the store)
      ...(isFlagEnabled("seasonalAccessories") &&
      getActiveSeason() !== undefined
        ? { accessory: loadAccessory() }
        : {}),
      // Always send kidsGuide on hello (including the first hello before welcome)
      // so the server locks kids-guide sessions immediately. Older servers parse
      // hello with a plain z.object, which strips unknown keys.
      ...(leaderboardSubmitBlocked(
        window.location.pathname,
        document.referrer,
        sessionStorage,
      )
        ? { kidsGuide: true as const }
        : {}),
    };
  }

  private open(status: ConnectionStatus): void {
    clearTimeout(this.reconnectTimer);
    this.handlers.onStatus(status);
    this.helloDone = false;
    this.samples = [];
    this.pingSentAt.clear();
    const ws = new WebSocket(wsUrl(window.location, CONFIGURED_WS_URL));
    this.ws = ws;

    ws.addEventListener("open", () => {
      for (let i = 0; i < PING_SAMPLES; i++) {
        const t = Date.now() + i / 1000;
        this.pingSentAt.set(t, Date.now());
        this.sendNow({ type: "ping", t });
      }
      this.sendNow(this.helloMessage());
    });

    ws.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }
      if (typeof msg !== "object" || typeof msg.type !== "string") return;
      this.receive(msg);
    });

    ws.addEventListener("close", (event) => {
      if (this.ws !== ws) return;
      this.ws = undefined;
      this.helloDone = false;
      if (this.closedByUser) {
        this.handlers.onStatus("idle");
        return;
      }
      if (NO_RECONNECT_CODES.has(event.code)) {
        this.queue = [];
        this.handlers.onStatus("idle");
        this.handlers.onTerminated(event.code);
        return;
      }
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    const delay =
      RECONNECT_DELAYS[
        Math.min(this.reconnectAttempt, RECONNECT_DELAYS.length - 1)
      ] ?? 4000;
    this.reconnectAttempt++;
    this.handlers.onStatus("reconnecting");
    this.reconnectTimer = setTimeout(() => this.open("reconnecting"), delay);
  }

  private receive(msg: ServerMessage): void {
    if (msg.type === "pong") {
      const sentAt = this.pingSentAt.get(msg.t);
      if (sentAt === undefined) return;
      this.pingSentAt.delete(msg.t);
      this.samples.push({
        sentAt,
        serverNow: msg.serverNow,
        receivedAt: Date.now(),
      });
      this.offset = computeClockOffset(this.samples);
      return;
    }
    if (msg.type === "upgrade_required") {
      // the server closes with 4003 next; never retry with this build
      this.upgradeRequired = true;
      return;
    }
    if (msg.type === "welcome" && !isServerProtocolSupported(msg.protocol)) {
      this.upgradeRequired = true;
      const ws = this.ws;
      this.ws = undefined;
      this.helloDone = false;
      this.queue = [];
      ws?.close(1000);
      this.handlers.onStatus("idle");
      this.handlers.onTerminated(CLOSE_UPGRADE_REQUIRED);
      return;
    }
    if (msg.type === "welcome") {
      saveSession({ playerId: msg.playerId, sessionToken: msg.sessionToken });
      this.helloDone = true;
      this.reconnectAttempt = 0;
      this.handlers.onStatus("open");
      const queued = this.queue;
      this.queue = [];
      for (const q of queued) this.sendNow(q);
    }
    this.handlers.onMessage(msg);
  }

  private sendNow(msg: ClientMessage): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }
}
