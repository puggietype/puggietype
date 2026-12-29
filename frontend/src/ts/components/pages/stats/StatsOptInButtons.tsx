import { JSXElement } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { isStatsOptIn, setStatsOptIn } from "../../../stats/opt-in";
import { Button } from "../../common/Button";

/** off/on pair (aria-pressed), like the Ghost Race setting */
export function StatsOptInButtons(): JSXElement {
  return (
    <div class="grid grid-cols-2 gap-2">
      <Button
        active={!isStatsOptIn()}
        ariaPressed={!isStatsOptIn()}
        class="min-h-11"
        onClick={() => setStatsOptIn(false)}
        dataset={{ "data-testid": "stats-opt-in-off" }}
      >
        {statsCopy.optIn.off}
      </Button>
      <Button
        active={isStatsOptIn()}
        ariaPressed={isStatsOptIn()}
        class="min-h-11"
        onClick={() => setStatsOptIn(true)}
        dataset={{ "data-testid": "stats-opt-in-on" }}
      >
        {statsCopy.optIn.on}
      </Button>
    </div>
  );
}
