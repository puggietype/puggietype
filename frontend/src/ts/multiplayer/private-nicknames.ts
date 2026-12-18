/**
 * Private-room nicknames (pure, no Solid): where a custom name is allowed, which errors the
 * nickname UI shows inline, and the one localStorage key that remembers the last name for the
 * next private room. The server checks the rules; the client only trims and caps the length.
 */
import {
  NICKNAME_MAX_LENGTH,
  NICKNAME_MIN_LENGTH,
  type ErrorCode,
  type RoomState,
} from "./protocol";

/** this browser only; nothing else about the nickname is stored */
export const NICKNAME_STORAGE_KEY = "puggie-private-nickname";

/** a private room we're about to enter: the nickname prompt answers it */
export type PrivateEntry = { kind: "create" } | { kind: "join"; code: string };

/** create / join errors the prompt shows inline (the room code is kept for a retry) */
export const ENTRY_NICKNAME_ERRORS: ReadonlySet<ErrorCode> = new Set([
  "INVALID_NICKNAME",
  "NICKNAME_TAKEN",
  "NICKNAME_UNAVAILABLE",
  "RATE_LIMITED",
]);

/** errors that answer a pending `player:nickname` (shown inline in the lobby) */
export const LOBBY_NICKNAME_ERRORS: ReadonlySet<ErrorCode> = new Set([
  ...ENTRY_NICKNAME_ERRORS,
  "WRONG_PHASE",
  "NOT_IN_ROOM",
  "FEATURE_DISABLED",
  "BAD_MESSAGE",
]);

/** private, unlisted, not Quick Match, no bots: the only rooms with custom names */
export function nicknameRoomEligible(
  room: Pick<RoomState, "open" | "quickMatch" | "players">,
): boolean {
  return !room.open && !room.quickMatch && !room.players.some((p) => p.isBot);
}

/** what we send: trimmed, at most NICKNAME_MAX_LENGTH code points ("" = the pug name) */
export function cleanNickname(raw: string): string {
  return [...raw.trim()].slice(0, NICKNAME_MAX_LENGTH).join("").trim();
}

/** "" (pug name) or 2-16 code points; the server still has the final say */
export function nicknameLengthOk(nickname: string): boolean {
  const n = [...nickname].length;
  return n === 0 || n >= NICKNAME_MIN_LENGTH;
}

/** the server trims and NFC-normalises, so compare that form */
export function sameNickname(a: string, b: string): boolean {
  return a.trim().normalize("NFC") === b.trim().normalize("NFC");
}

type NicknameStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function loadSavedNickname(
  storage: NicknameStorage | undefined,
): string {
  try {
    return cleanNickname(storage?.getItem(NICKNAME_STORAGE_KEY) ?? "");
  } catch {
    return "";
  }
}

/** "" forgets the saved name */
export function saveNickname(
  storage: NicknameStorage | undefined,
  nickname: string,
): void {
  try {
    const clean = cleanNickname(nickname);
    if (clean === "") storage?.removeItem(NICKNAME_STORAGE_KEY);
    else storage?.setItem(NICKNAME_STORAGE_KEY, clean);
  } catch {
    // private mode / full storage: the name just isn't remembered
  }
}
