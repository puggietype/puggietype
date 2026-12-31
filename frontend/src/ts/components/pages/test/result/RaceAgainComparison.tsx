import { createSignal, For, JSXElement, onMount, Show } from "solid-js";

import { getConfig } from "../../../../config/store";
import {
  AttemptComparison,
  formatComparison,
  RACE_AGAIN_LABEL,
  speedUnitFor,
} from "../../../../test/race-again";
import { get as getTypingSpeedUnit } from "../../../../utils/typing-speed-units";

/**
 * raceAgain flag: this run against the previous attempt on the same text.
 * The lines fill the (already mounted) status region after mount so screen
 * readers announce them once.
 */
export function RaceAgainComparison(props: {
  comparison: AttemptComparison;
}): JSXElement {
  const [ready, setReady] = createSignal(false);
  onMount(() => setReady(true));
  const text = () => {
    const unit = getConfig.typingSpeedUnit;
    return formatComparison(
      props.comparison,
      speedUnitFor(unit, (wpm) => getTypingSpeedUnit(unit).fromWpm(wpm)),
    );
  };
  return (
    <section
      class="mb-4 grid w-fit max-w-full gap-1 rounded-lg bg-sub-alt px-3 py-2 text-sm text-text sm:px-4 sm:py-3"
      aria-labelledby="race-again-title"
      data-testid="race-again-result"
    >
      <h2 id="race-again-title" class="text-base font-semibold">
        {RACE_AGAIN_LABEL}
      </h2>
      <div role="status" class="grid gap-1">
        <Show when={ready()}>
          <p>
            Previous attempt on this text:{" "}
            <span class="font-semibold" data-testid="race-again-previous">
              <Parts text={text().previous} />
            </span>
          </p>
          <p>
            This attempt:{" "}
            <span class="font-semibold" data-testid="race-again-delta">
              <Parts text={text().current} />
            </span>
          </p>
        </Show>
      </div>
    </section>
  );
}

/** "62 WPM · 96% accuracy": each half unbroken, the line may wrap at the dot */
function Parts(props: { text: string }): JSXElement {
  return (
    <For each={props.text.split(" · ")}>
      {(part, i) => (
        <>
          <Show when={i() > 0}> · </Show>
          <span class="whitespace-nowrap">{part}</span>
        </>
      )}
    </For>
  );
}
