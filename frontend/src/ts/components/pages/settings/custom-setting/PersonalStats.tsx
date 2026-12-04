import { JSXElement } from "solid-js";

import { statsCopy } from "../../../../stats/copy";
import { Button } from "../../../common/Button";
import { showResetStatsModal } from "../../stats/reset-stats-modal";
import { StatsOptInButtons } from "../../stats/StatsOptInButtons";
import { SearchableSetting } from "../SearchableSetting";

/** keep stats on this device + reset; SettingsPage renders it only with statsEnabled() */
export function PersonalStats(): JSXElement {
  return (
    <SearchableSetting
      key="personalStats"
      title="personal stats"
      description="Keep your finished solo tests on this device for the Stats page. Saved on your device only; turn it off to stop saving new tests."
      extraSearchKeywords="stats history keep weak keys streak bests reset"
      fa={{ icon: "fa-chart-line" }}
      inputs={
        <div class="grid gap-2">
          <StatsOptInButtons />
          <Button
            danger
            onClick={() =>
              showResetStatsModal(
                () => undefined,
                () => undefined,
              )
            }
            dataset={{ "data-testid": "settings-stats-reset" }}
          >
            {statsCopy.reset.button}
          </Button>
        </div>
      }
    />
  );
}
