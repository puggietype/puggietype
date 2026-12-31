import { resolveAccessory, type AccessoryId } from "./seasons";

/** own key: never touches puggie-stats / puggie-progress */
export const ACCESSORY_KEY = "puggie-accessory";

/** the saved accessory if it's in season today, else "none" */
export function loadAccessory(
  storage: Pick<Storage, "getItem"> = localStorage,
  now: Date = new Date(),
): AccessoryId {
  return resolveAccessory(storage.getItem(ACCESSORY_KEY), now);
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
