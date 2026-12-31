import { JSXElement } from "solid-js";

import { getActiveSeason } from "../../../../accessories/seasons";
import { AccessoryPicker } from "../../../../multiplayer/components/AccessoryPicker";
import { CharacterImage } from "../../../../multiplayer/components/CharacterImage";
import { setAccessory } from "../../../../multiplayer/race";
import { myAccessory, myCharacter } from "../../../../multiplayer/store";
import { SearchableSetting } from "../SearchableSetting";

/** seasonal pick, saved locally (shared with the room in multiplayer); SettingsPage renders it only while accessoriesOn() */
export function SeasonalAccessory(): JSXElement {
  return (
    <SearchableSetting
      key="seasonalAccessory"
      title="seasonal accessory"
      description="Free seasonal item for your dog. Saved on this device. In multiplayer, other racers can see it too. Hides automatically when the season ends."
      extraSearchKeywords="accessory hat beanie top hat party hat earmuffs snowflake bow winter new year dog puggie cosmetic"
      fa={{ icon: "fa-snowflake" }}
      inputs={
        <div class="grid min-w-0 justify-items-center gap-3 max-sm:pr-16 max-sm:pb-24">
          <CharacterImage
            character={myCharacter()}
            frame="idle"
            accessory={myAccessory()}
            class="h-24 w-24"
            testId="seasonal-accessory-preview"
          />
          <AccessoryPicker
            selected={myAccessory()}
            onSelect={setAccessory}
            compact
            seasonName={getActiveSeason()?.name}
          />
        </div>
      }
    />
  );
}
