import { resolveAccessory, type AccessoryId } from "./seasons";

/** own key: never touches puggie-stats / puggie-progress */
export const ACCESSORY_KEY = "puggie-accessory";

/**
 * the saved accessory if it's in season today, else "none"; an out-of-season
 * or unknown value is removed so it doesn't come back next season
 */
export function loadAccessory(
  storage: Pick<Storage, "getItem"> &
    Partial<Pick<Storage, "removeItem">> = localStorage,
  now: Date = new Date(),
): AccessoryId {
  const stored = storage.getItem(ACCESSORY_KEY);
  const accessory = resolveAccessory(stored, now);
  if (stored !== null && accessory === "none") {
    storage.removeItem?.(ACCESSORY_KEY);
  }
  return accessory;
}

export function saveAccessory(
  accessory: AccessoryId,
  storage: Pick<Storage, "setItem" | "removeItem"> = localStorage,
): void {
  if (accessory === "none") {
    storage.removeItem(ACCESSORY_KEY);
  } else {
    storage.setItem(ACCESSORY_KEY, accessory);
  }
}
