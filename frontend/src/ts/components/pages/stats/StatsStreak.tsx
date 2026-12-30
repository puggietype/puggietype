import { For, JSXElement } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { streaks, stripDays } from "../../../stats/derive";
import { StatsStore } from "../../../stats/store";
import { cn } from "../../../utils/cn";
import { H2 } from "../../common/Headers";

export function StatsStreak(props: {
  store: StatsStore;
  now: number;
}): JSXElement {
  const s = (): ReturnType<typeof streaks> =>
    streaks(props.store.days, props.now);
  const copy = statsCopy.streak;
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-streak-title"
      data-testid="stats-streak"
    >
      <H2
        id="stats-streak-title"
        text={copy.title}
        fa={{ icon: "fa-fire" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <dl class="grid grid-cols-3 gap-3">
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">{copy.current}</dt>
          <dd class="text-2xl text-main">{copy.days(s().current)}</dd>
          <dd class="text-sm text-sub">{copy.currentHint}</dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">{copy.best}</dt>
          <dd class="text-2xl text-main">{copy.days(s().best)}</dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">{copy.last30}</dt>
          <dd class="text-2xl text-main">{s().last30}</dd>
        </div>
      </dl>
      <ol
        class="grid grid-cols-[repeat(15,minmax(0,1fr))] gap-1 sm:grid-cols-[repeat(30,minmax(0,1fr))]"
        aria-label={copy.strip}
        data-testid="stats-strip"
      >
        <For each={stripDays(props.store, props.now)}>
          {(day) => (
            <li
              class={cn("aspect-square rounded-sm bg-sub-alt", {
                "bg-sub": day.tests > 0 && day.tests < 3,
                "bg-main": day.tests >= 3,
              })}
              title={day.label}
            >
              <span class="sr-only">{day.label}</span>
            </li>
          )}
        </For>
      </ol>
    </section>
  );
}
