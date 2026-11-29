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
