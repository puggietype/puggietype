import { JSXElement } from "solid-js";

import { gainText } from "../../../../progress/copy";
import { ProgressGain } from "../../../../progress/progress";
import { Fa } from "../../../common/Fa";

/** one line under the main stats when this test reached a level or badge */
export function ProgressResultNote(props: { gain: ProgressGain }): JSXElement {
  return (
    <p
      class="mb-4 flex items-baseline gap-2 text-sm text-text"
      role="status"
      data-testid="progress-result-note"
    >
      <span aria-hidden="true">
        <Fa icon="fa-award" class="text-main" />
      </span>
      <span>{gainText(props.gain)}</span>
    </p>
  );
}
