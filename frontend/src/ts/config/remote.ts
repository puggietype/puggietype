import * as ConfigSchemas from "@monkeytype/schemas/configs";

import { migrateConfig } from "./utils";
import { applyConfig } from "./lifecycle";
import { saveFullConfigToLocalStorage } from "./persistence";
import Ape from "../ape";
import { SnapshotInitError } from "../utils/snapshot-init-error";
import { getDefaultConfig } from "../constants/default-config";
import { getPersistentConfig } from "./persistent";
import { runRemoteConfigVersionMigration } from "./version";
import { getAuthenticatedUser } from "../firebase";
import { saveConfigSilently } from "../ape/config";

export async function updateFromServer(): Promise<void> {
  const { config: remoteConfig } = runRemoteConfigVersionMigration(
    await getRemoteConfig(),
    getAuthenticatedUser()?.uid,
    localStorage,
    saveConfigSilently,
  );

  // the player's real settings, not a daily challenge's temporary ones
  const areConfigsEqual =
    JSON.stringify(getPersistentConfig()) === JSON.stringify(remoteConfig);

  if (!areConfigsEqual) {
    console.log(
      "no local config or local and db configs are different - applying db",
    );
    await applyConfig(remoteConfig, { background: true });
    saveFullConfigToLocalStorage(true);
  }
}

async function getRemoteConfig(): Promise<ConfigSchemas.Config> {
  const response = await Ape.configs.get();

  if (response.status !== 200) {
    throw new SnapshotInitError(
      `${response.body.message} (config)`,
      response.status,
    );
  }

  const configData = response.body.data;
  if (configData !== null && "config" in configData) {
    throw new Error(
      "Config data is not in the correct format. Please refresh the page or contact support.",
    );
  }

  if (configData === undefined || configData === null) {
    return {
      ...getDefaultConfig(),
    };
  } else {
    return migrateConfig(configData);
  }
}
