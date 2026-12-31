import { createSignal, JSXElement, onMount, Show } from "solid-js";

import { getConfig } from "../../../../config/store";
import {
  AttemptComparison,
  DeltaView,
  formatComparison,
  RACE_AGAIN_COMPARISON_TITLE,
  speedUnitFor,
} from "../../../../test/race-again";
import { cn } from "../../../../utils/cn";
import { get as getTypingSpeedUnit } from "../../../../utils/typing-speed-units";

/**
 * raceAgain flag: this run against the previous attempt on the same text.
 * The groups fill the (already mounted) status region after mount so screen
 * readers announce them once.
 */
export function RaceAgainComparison(props: {
  comparison: AttemptComparison;
}): JSXElement {
  const [ready, setReady] = createSignal(false);
  onMount(() => setReady(true));
  const view = () => {
    const unit = getConfig.typingSpeedUnit;
    return formatComparison(
      props.comparison,
      speedUnitFor(
        unit,
        (wpm) => getTypingSpeedUnit(unit).fromWpm(wpm),
        getConfig.alwaysShowDecimalPlaces,
      ),
    );
  };
  return (
    <section
      class="mb-4 grid gap-1 rounded-lg bg-sub-alt px-3 py-2 text-sm sm:px-4 sm:py-3"
      aria-labelledby="race-again-title"
      data-testid="race-again-result"
    >
      <h2 id="race-again-title" class="text-sm font-normal text-sub">
        {RACE_AGAIN_COMPARISON_TITLE}
      </h2>
      {/* phones: last/this try side by side, change below; sm+: one row, change on the right */}
      <div
        role="status"
        class="grid grid-cols-2 gap-x-3 gap-y-2 sm:flex sm:flex-wrap sm:items-start sm:gap-x-6"
      >
        <Show when={ready()}>
          <Group label="last try" testId="race-again-previous">
            <Attempt
              speed={view().previous.speed}
              acc={view().previous.acc}
              unit={view().unit}
            />
          </Group>
          <span
            aria-hidden="true"
            class="self-end text-base text-sub max-sm:hidden"
          >
            →
          </span>
          <Group label="this try" testId="race-again-current">
            <Attempt
              speed={view().current.speed}
              acc={view().current.acc}
              unit={view().unit}
            />
          </Group>
          <Group
            label="change"
            testId="race-again-delta"
            class="max-sm:col-span-2 sm:ml-auto sm:text-right"
          >
            <span class="flex flex-wrap gap-2 sm:justify-end">
              <Chip delta={view().speed} />
              <Chip delta={view().acc} />
            </span>
          </Group>
        </Show>
      </div>
    </section>
  );
}

function Group(props: {
  label: string;
  testId: string;
  class?: string;
  children: JSXElement;
}): JSXElement {
  return (
    <div class={cn("grid gap-0.5", props.class)} data-testid={props.testId}>
      <div class="text-sub">{props.label}</div>
      <div class="text-base text-main">{props.children}</div>
    </div>
  );
}

/**
 * phones: "134 wpm" over "97% accuracy", no separator; sm+: one line
 * "134 wpm · 97% accuracy". Spaces keep the text readable as one phrase.
 */
function Attempt(props: {
  speed: string;
  acc: string;
  unit: string;
}): JSXElement {
  return (
    <span class="flex flex-col whitespace-nowrap sm:flex-row sm:gap-1.5">
      <span>
        {props.speed} {props.unit}
      </span>{" "}
      <span aria-hidden="true" class="text-sub max-sm:hidden">
        ·
      </span>{" "}
      <span class="max-sm:text-sm">{props.acc} accuracy</span>
    </span>
  );
}

const ARROW = { up: "↑", down: "↓", same: "=" } as const;

/** up: accent; down: plain text (not alarming); same: muted. Arrow + sign too */
function Chip(props: { delta: DeltaView }): JSXElement {
  return (
    <span
      class={cn(
        "inline-flex items-center gap-1 rounded px-2 py-0.5 text-sm whitespace-nowrap ring-1",
        props.delta.dir === "up" && "text-main ring-main",
        props.delta.dir === "down" && "text-text ring-sub",
        props.delta.dir === "same" && "text-sub ring-sub",
      )}
      data-dir={props.delta.dir}
    >
      <span aria-hidden="true">{ARROW[props.delta.dir]}</span>
      <span aria-hidden="true">{props.delta.text}</span>
      <span class="sr-only">{props.delta.spoken}</span>
    </span>
  );
}
