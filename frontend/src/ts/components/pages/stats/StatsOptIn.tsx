import { JSXElement } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { StatsOptInButtons } from "./StatsOptInButtons";

/** /stats: the labelled "keep stats on this device" switch */
export function StatsOptIn(): JSXElement {
  return (
    <div
      role="group"
      aria-labelledby="stats-opt-in-label"
      class="grid items-center gap-2 sm:grid-cols-[auto_minmax(0,16rem)] sm:gap-4"
      data-testid="stats-opt-in"
    >
      <span id="stats-opt-in-label" class="text-text">
        {statsCopy.optIn.label}
      </span>
      <StatsOptInButtons />
    </div>
  );
}
