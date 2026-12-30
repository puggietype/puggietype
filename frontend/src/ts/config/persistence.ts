import { Config as ConfigSchema } from "@monkeytype/schemas/configs";
import { saveConfig } from "../ape/config";
import { getUserId } from "../states/core";
import { setAccountButtonSpinner } from "../states/header";
import { Config } from "./store";
import { getPersistentConfig } from "./persistent";
import * as ConfigSchemas from "@monkeytype/schemas/configs";
import { getDefaultConfig } from "../constants/default-config";
import { migrateConfig } from "./utils";
import { LocalStorageWithSchema } from "../utils/local-storage-with-schema";
import { isObject } from "../utils/misc";
import { debounce } from "throttle-debounce";
import { recordUserConfigVersion } from "./version";

let configToSend: Partial<ConfigSchemas.Config> = {};

// accounts settings sync (VITE_FEATURE_ACCOUNTS): accounts/settings-sync sets
// it while signed in; the legacy saveConfig path below is unchanged
let accountsConfigSaved: (() => void) | undefined;

export function setAccountsConfigSavedListener(
  listener: (() => void) | undefined,
): void {
  accountsConfigSaved = listener;
}

function notifyAccountsConfigSaved(): void {
  try {
    accountsConfigSaved?.();
  } catch {
    // a sync problem never breaks saving the config
  }
}

export const configLS = new LocalStorageWithSchema({
  key: "config",
  schema: ConfigSchemas.ConfigSchema,
  fallback: getDefaultConfig(),
  migrate: (value, _issues) => {
    if (!isObject(value)) {
      return getDefaultConfig();
    }
    //todo maybe send a full config to db so that it removes legacy values
    return migrateConfig(value);
  },
});

export function saveToLocalStorage(
  key: keyof ConfigSchema,
  nosave = false,
  noDbCheck = false,
): void {
  if (nosave) return;
  // the key being saved is the player's choice; temporary settings (daily
  // challenge) are saved as the player's real values
  configLS.set(getPersistentConfig([key]));
  if (!noDbCheck) {
    //@ts-expect-error this is fine
    configToSend[key] = Config[key];
    saveToDatabase();
    if (__FEATURE_ACCOUNTS__) notifyAccountsConfigSaved();
  }
}

export function saveFullConfigToLocalStorage(noDbCheck = false): void {
  console.log("saving full config to localStorage");
  const config = getPersistentConfig();
  configLS.set(config);
  if (!noDbCheck) {
    // user pushed a whole config (import, preset): its pug value is their choice
    recordUserConfigVersion(getUserId(), localStorage);
    setAccountButtonSpinner(true);
    void saveConfig(config).finally(() => {
      setAccountButtonSpinner(false);
    });
    if (__FEATURE_ACCOUNTS__) notifyAccountsConfigSaved();
  }
}

const saveToDatabase = debounce(1000, () => {
  if (Object.keys(configToSend).length > 0) {
    setAccountButtonSpinner(true);
    void saveConfig(configToSend).finally(() => {
      setAccountButtonSpinner(false);
    });
  }
  configToSend = {};
});

export function resetPendingConfigSync(
  newConfigToSend: Partial<ConfigSchemas.Config>,
): void {
  configToSend = newConfigToSend;
}
