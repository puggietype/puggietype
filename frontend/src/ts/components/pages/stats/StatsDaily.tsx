import { JSXElement, Show } from "solid-js";

import { enterDaily } from "../../../daily/controller";
import { dailyStreak, formatDailyBest } from "../../../daily/derive";
import { formatUtcDayLabel, utcDay } from "../../../daily/picker";
import { StatsStore } from "../../../stats/store";
import { Button } from "../../common/Button";
import { H2 } from "../../common/Headers";

/** /stats: today's daily challenge, days completed and the daily streak */
export function StatsDaily(props: {
  store: StatsStore;
  now: number;
}): JSXElement {
  const today = (): string => utcDay(props.now);
  const daily = () => props.store.daily ?? {};
  const todays = () => daily()[today()];
  const days = (): string[] => Object.keys(daily());
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-daily-title"
      data-testid="stats-daily"
    >
      <H2
        id="stats-daily-title"
        text="Daily Challenge"
        fa={{ icon: "fa-calendar-day" }}
        class="pb-0 text-[1.5em]"
      />
      <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">Today, {formatUtcDayLabel(today())}</dt>
          <dd class="grid justify-items-start gap-2 text-main">
            <Show
              when={todays()}
              fallback={
                <Button
                  href="/"
                  router-link
                  text="Play today's daily"
                  fa={{ icon: "fa-calendar-day" }}
                  class="min-h-11"
                  dataset={{ "data-testid": "stats-daily-play" }}
                  onClick={() => void enterDaily(Date.now(), false)}
                />
              }
            >
              {(entry) => (
                <span data-testid="stats-daily-today">
                  <span class="text-2xl">{formatDailyBest(entry())}</span>
                  <span class="block text-sm text-sub">
                    {entry().attempts === 1
                      ? "1 attempt"
                      : `${entry().attempts} attempts`}
                  </span>
                </span>
              )}
            </Show>
          </dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">Dailies completed</dt>
          <dd class="text-2xl text-main" data-testid="stats-daily-total">
            {days().length}
          </dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-sub">Daily streak</dt>
          <dd class="text-2xl text-main" data-testid="stats-daily-streak">
            {(() => {
              const n = dailyStreak(days(), today());
              return n === 1 ? "1 day" : `${n} days`;
            })()}
          </dd>
        </div>
      </dl>
    </section>
  );
}
