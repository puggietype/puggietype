import { For, JSXElement, Show } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { formatDuration, tiles } from "../../../stats/derive";
import { StatsStore } from "../../../stats/store";

const round = (n: number | null, suffix = ""): string =>
  n === null ? "-" : `${Math.round(n)}${suffix}`;

export function StatsTiles(props: {
  store: StatsStore;
  now: number;
  /** set when the daily card (with its own "daily streak") is shown above */
  streakHint?: boolean;
}): JSXElement {
  const items = (): { label: string; value: string; hint?: string }[] => {
    const t = tiles(props.store, props.now);
    const c = statsCopy.tiles;
    return [
      { label: c.tests, value: t.tests.toLocaleString("en-US") },
      { label: c.timeTyping, value: formatDuration(t.timeTyping) },
      { label: c.avgWpm, value: round(t.avgWpm) },
      { label: c.bestWpm, value: round(t.bestWpm) },
      { label: c.avgAcc, value: round(t.avgAcc, "%") },
      {
        label: c.streak,
        value: statsCopy.streak.days(t.streak),
        hint: props.streakHint ? statsCopy.streak.currentHint : undefined,
      },
    ];
  };
  return (
    <section aria-label={statsCopy.tiles.tilesLabel}>
      <dl class="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <For each={items()}>
          {(item) => (
            <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-4">
              <dt class="text-sm text-sub">{item.label}</dt>
              <dd class="text-3xl text-main" data-testid="stats-tile">
                {item.value}
              </dd>
              <Show when={item.hint}>
                {(hint) => (
                  <dd class="text-sm text-sub" data-testid="stats-tile-hint">
                    {hint()}
                  </dd>
                )}
              </Show>
            </div>
          )}
        </For>
      </dl>
    </section>
  );
}
