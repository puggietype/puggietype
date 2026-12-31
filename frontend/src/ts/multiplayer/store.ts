import { createSignal } from "solid-js";

import {
  getActiveSeason,
  resolveAccessory,
  type AccessoryId,
} from "../accessories/seasons";
import { loadAccessory, saveAccessory } from "../accessories/storage";

import { loadCharacter, saveCharacter } from "./character-storage";
import { isFlagEnabled } from "./feature-flags";
import { leaderboardSubmitBlocked } from "./leaderboards";
import type { RoomsList } from "./open-rooms";
import type { PrivateEntry } from "./private-nicknames";
import {
  canSendQuickChat,
  loadHidden,
  loadMuted,
  quickChatAvailable,
  type QuickChatContext,
  type QuickChatEntry,
} from "./quick-chat";
import type { QuickChatId } from "./quick-chat-presets";
import type { QueueState } from "./quick-match";
import {
  DEFAULT_CHARACTER,
  type Character,
  type Features,
  type PlayerProgress,
  type PlayerState,
  type RaceResult,
  type RoomState,
  type Settings,
} from "./protocol";

export type ConnectionStatus = "idle" | "connecting" | "open" | "reconnecting";

export type RaceInfo = {
  startAt: number;
  words: string[];
  settings: Settings;
};

const SHOW_CARETS_KEY = "puggie-mp-show-carets";

export const [connectionStatus, setConnectionStatus] =
  createSignal<ConnectionStatus>("idle");
export const [myId, setMyId] = createSignal<string | undefined>();
export const [room, setRoom] = createSignal<RoomState | undefined>();
export const [race, setRace] = createSignal<RaceInfo | undefined>();
export const [opponentProgress, setOpponentProgress] = createSignal<
  PlayerProgress[]
>([]);
/** our race:finish went out (or the server says we already finished) */
export const [raceFinished, setRaceFinished] = createSignal(false);
export const [results, setResults] = createSignal<RaceResult[] | undefined>();
export const [lastError, setLastError] = createSignal<string | undefined>();
/** room code from an /r/CODE invite link, consumed by the race page */
export const [inviteCode, setInviteCode] = createSignal<string | undefined>();
/** seconds left in the 3-2-1, 0 once racing, undefined outside a countdown */
export const [countdown, setCountdown] = createSignal<number | undefined>();

// nicknames are server-assigned now; drop the one older builds stored
localStorage.removeItem("puggie-mp-name");

const [showOpponentCarets, setShowOpponentCaretsSignal] = createSignal(
  localStorage.getItem(SHOW_CARETS_KEY) !== "false",
);
export { showOpponentCarets };

export function setShowOpponentCarets(show: boolean): void {
  localStorage.setItem(SHOW_CARETS_KEY, String(show));
  setShowOpponentCaretsSignal(show);
}

const [savedCharacter, setSavedCharacterSignal] = createSignal(loadCharacter());
export { savedCharacter };

export function setSavedCharacter(character: Character): void {
  saveCharacter(character);
  setSavedCharacterSignal(character);
}

const [savedAccessory, setSavedAccessorySignal] =
  createSignal<AccessoryId>(loadAccessory());
export { savedAccessory };

export function setSavedAccessory(accessory: AccessoryId): void {
  saveAccessory(accessory);
  setSavedAccessorySignal(accessory);
}

/** feature flags from the server's welcome (absent: an older server) */
export const [serverFeatures, setServerFeatures] = createSignal<
  Features | undefined
>(undefined, { name: "serverFeatures" });

/** nickname from welcome, updated if a room rerolls it */
export const [myName, setMyName] = createSignal<string | undefined>(undefined, {
  name: "myName",
});

/** our generated pug name (welcome, or `generatedName` once a custom nickname is set) */
export const [myGeneratedName, setMyGeneratedName] = createSignal<
  string | undefined
>(undefined, { name: "myGeneratedName" });

/**
 * The private-room nickname prompt: "connecting" waits for welcome (features and pug name),
 * "prompt" shows it, "sending" waits for the create / join answer. `error` is the server's message.
 */
export type NicknameFlow = {
  entry: PrivateEntry;
  stage: "connecting" | "prompt" | "sending";
  error?: string;
};
export const [nicknameFlow, setNicknameFlow] = createSignal<
  NicknameFlow | undefined
>(undefined, { name: "nicknameFlow" });

/** lobby nickname edit: a `player:nickname` in flight, and the server's last rejection */
export const [lobbyNicknamePending, setLobbyNicknamePending] = createSignal(
  false,
  { name: "lobbyNicknamePending" },
);
export const [lobbyNicknameError, setLobbyNicknameError] = createSignal<
  string | undefined
>(undefined, { name: "lobbyNicknameError" });

/** the server we talked to publishes leaderboards */
export function leaderboardsOn(): boolean {
  return serverFeatures()?.leaderboards === true;
}

/** dog picking is on here (client flag) and on the server we talk to */
export function characterSelectOn(): boolean {
  return (
    isFlagEnabled("characterSelect") &&
    serverFeatures()?.characterSelect === true
  );
}

/** open rooms are on here (client flag) and on the server we talk to */
export function openRoomsOn(): boolean {
  return isFlagEnabled("openRooms") && serverFeatures()?.openRooms === true;
}

/** Quick Match is on here (client flag) and on the server we talk to */
export function quickMatchOn(): boolean {
  return isFlagEnabled("quickMatch") && serverFeatures()?.quickMatch === true;
}

/** player reports are on here (client flag) and on the server we talk to */
export function reportOn(): boolean {
  return isFlagEnabled("report") && serverFeatures()?.report === true;
}

/** quick-chat is on here (client flag) and on the server we talk to */
export function quickChatOn(): boolean {
  return isFlagEnabled("quickChat") && serverFeatures()?.quickChat === true;
}

/** true between createRoom({ open: true }) and the room:state that confirms open:true (prevents private-room UI flash) */
export const [openingRoom, setOpeningRoom] = createSignal(false, {
  name: "openingRoom",
});

/** private-room nicknames are on here (client flag) and on the server we talk to, and never in the kids flow */
export function privateNicknamesOn(): boolean {
  return (
    isFlagEnabled("privateNicknames") &&
    serverFeatures()?.privateNicknames === true &&
    !kidsFlow()
  );
}

/** 16-player private rooms are on here (client flag) and on the server we talk to */
export function privateRooms16On(): boolean {
  return (
    isFlagEnabled("privateRooms16") && serverFeatures()?.privateRooms16 === true
  );
}

/** this tab is in the kids flow (a kids guide page, or arrived from one): quick-chat and nicknames never show */
export function kidsFlow(): boolean {
  try {
    return leaderboardSubmitBlocked(
      window.location.pathname,
      document.referrer,
      sessionStorage,
    );
  } catch {
    return false;
  }
}

export function browserStorage(
  which: "session" | "local",
): Storage | undefined {
  try {
    return which === "session" ? sessionStorage : localStorage;
  } catch {
    return undefined;
  }
}

/** players we muted for quick-chat (this tab only; sessionStorage) */
export const [mutedPlayers, setMutedPlayersSignal] = createSignal<
  ReadonlySet<string>
>(new Set(loadMuted(browserStorage("session"))), { name: "mutedPlayers" });

/** "hide quick-chat" (localStorage) */
export const [quickChatHidden, setQuickChatHiddenSignal] = createSignal(
  loadHidden(browserStorage("local")),
  { name: "quickChatHidden" },
);

/** the last few quick-chat messages in this room, newest last (memory only) */
export const [quickChatFeed, setQuickChatFeed] = createSignal<
  readonly QuickChatEntry[]
>([], { name: "quickChatFeed" });

/** each player's most recent quick-chat (a short-lived bubble after their name); cleared when the next race starts */
export const [quickChatLatest, setQuickChatLatest] = createSignal<
  ReadonlyMap<string, QuickChatEntry>
>(new Map(), { name: "quickChatLatest" });

/** send cooldown (timestamp ms, 0 = none) and ids locked by the same-id repeat window */
export const [quickChatCooldownUntil, setQuickChatCooldownUntil] = createSignal(
  0,
  { name: "quickChatCooldownUntil" },
);
export const [quickChatRepeatLocked, setQuickChatRepeatLocked] = createSignal<
  ReadonlySet<QuickChatId>
>(new Set(), { name: "quickChatRepeatLocked" });
/** "slow down a moment": a send was refused; clears itself */
export const [quickChatSlowHint, setQuickChatSlowHint] = createSignal(false, {
  name: "quickChatSlowHint",
});

/** inputs to the pure visibility rules, read from the live signals */
export function quickChatContext(): QuickChatContext {
  const r = room();
  return {
    on: quickChatOn(),
    kids: kidsFlow(),
    room:
      r === undefined
        ? undefined
        : { quickMatch: r.quickMatch, open: r.open, phase: r.phase },
    hidden: quickChatHidden(),
  };
}

/** the quick-chat panel belongs on screen (flag, private room, not kids); it may still be hidden by the player */
export function quickChatAvailableNow(): boolean {
  return quickChatAvailable(quickChatContext());
}

/** the picker can send right now (cooldown aside) */
export function quickChatCanSendNow(): boolean {
  return canSendQuickChat(quickChatContext());
}

/** our Quick Match wait, undefined when not queued */
export const [queue, setQueue] = createSignal<QueueState | undefined>();

export type ReportStatus = "sending" | "received";

/** reports we sent in this room, by player id */
export const [reports, setReports] = createSignal<
  ReadonlyMap<string, ReportStatus>
>(new Map());

/** the public lobby list while the hub watches it */
export const [openRooms, setOpenRooms] = createSignal<RoomsList | undefined>();

/** the dog we type as: our seat's in a room, else the saved pick (solo) */
export function myCharacter(): Character {
  if (!isFlagEnabled("characterSelect")) return DEFAULT_CHARACTER;
  const seat = room()?.players.find((p) => p.id === myId());
  return seat?.character ?? savedCharacter();
}

/** accessories show: client flag on and a season is running today */
export function accessoriesOn(): boolean {
  return (
    isFlagEnabled("seasonalAccessories") && getActiveSeason() !== undefined
  );
}

/** our accessory: the seat's when the server relays them, else the saved pick */
export function myAccessory(): AccessoryId {
  if (!accessoriesOn()) return "none";
  if (room() !== undefined && serverFeatures()?.accessories === true) {
    const seat = room()?.players.find((p) => p.id === myId());
    return resolveAccessory(seat?.accessory ?? savedAccessory());
  }
  return resolveAccessory(savedAccessory());
}

/** what a seat wears; others only when the server relays accessories */
export function playerAccessory(
  player: Pick<PlayerState, "id" | "accessory"> | undefined,
): AccessoryId {
  if (!accessoriesOn()) return "none";
  if (player !== undefined && player.id === myId()) return myAccessory();
  if (serverFeatures()?.accessories === true) {
    return resolveAccessory(player?.accessory);
  }
  return "none";
}

/** ready-up and the next start happen on the results screen (not Quick Match) */
export function resultsReadyOn(): boolean {
  return (
    serverFeatures()?.resultsReady === true && room()?.quickMatch === false
  );
}

/** we're on the room's lobby screen while it races or shows results without us */
export function meInLobby(): boolean {
  return room()?.players.find((p) => p.id === myId())?.inLobby === true;
}

export function isHost(): boolean {
  const r = room();
  return r !== undefined && r.hostId === myId();
}

/** a multiplayer race owns the test page (countdown, racing or results) */
export function inRace(): boolean {
  return race() !== undefined;
}

/** the race page shows a room's podium (race over, still in the room) */
export function onRaceResults(): boolean {
  return room() !== undefined && results() !== undefined;
}
