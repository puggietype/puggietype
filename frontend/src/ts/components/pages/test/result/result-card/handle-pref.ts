import { browserStorage } from "../../../../../multiplayer/store";

/** "1" when the player put their handle on result cards; absent = off */
export const SHOW_HANDLE_KEY = "puggie-result-card-show-handle";

/** this browser only, never synced or exported; off by default */
export function loadShowHandle(
  storage: Pick<Storage, "getItem"> | undefined = browserStorage("local"),
): boolean {
  try {
    return storage?.getItem(SHOW_HANDLE_KEY) === "1";
  } catch {
    return false;
  }
}

export function saveShowHandle(
  on: boolean,
  storage: Pick<Storage, "setItem" | "removeItem"> | undefined = browserStorage(
    "local",
  ),
): void {
  try {
    if (on) storage?.setItem(SHOW_HANDLE_KEY, "1");
    else storage?.removeItem(SHOW_HANDLE_KEY);
  } catch {
    // storage blocked: the choice lasts until the modal closes
  }
}

export function clearShowHandle(
  storage: Pick<Storage, "removeItem"> | undefined = browserStorage("local"),
): void {
  try {
    storage?.removeItem(SHOW_HANDLE_KEY);
  } catch {
    // storage blocked: nothing was saved
  }
}

// the last account uid this tab saw, in memory only (never stored)
let lastUid: string | null | undefined;

/**
 * Clears the opt-in on sign-out or when the signed-in account changes, so a
 * shared browser doesn't carry it to another account. A boot restore is the
 * first thing this tab sees and keeps it, so a reload doesn't wipe it.
 */
export function syncShowHandleAccount(
  uid: string | null,
  restored: boolean,
  storage: Pick<Storage, "removeItem"> | undefined = browserStorage("local"),
): void {
  const changed = lastUid === undefined ? !restored : uid !== lastUid;
  lastUid = uid;
  if (changed) clearShowHandle(storage);
}
