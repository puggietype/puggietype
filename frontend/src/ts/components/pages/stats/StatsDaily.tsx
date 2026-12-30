import { JSXElement, Show } from "solid-js";

import { enterDaily } from "../../../daily/controller";
import { dailyCopy, formatLocalTime } from "../../../daily/copy";
import { dailyStreak, formatDailyBest } from "../../../daily/derive";
import {
  formatUtcDayLabel,
  msUntilNextUtcDay,
  utcDay,
} from "../../../daily/picker";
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
        text={dailyCopy.title}
        fa={{ icon: "fa-calendar-day" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <dl class="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-text">
            {dailyCopy.today}, {formatUtcDayLabel(today())}
          </dt>
          <dd class="grid justify-items-start gap-2 text-text">
            <Show
              when={todays()}
              fallback={
                <Button
                  href="/"
                  router-link
                  text={dailyCopy.playToday}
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
                  <span class="block text-sm">
                    {dailyCopy.attempts(entry().attempts)}
                  </span>
                </span>
              )}
            </Show>
            <span class="text-sm" data-testid="stats-daily-next">
              {dailyCopy.nextAt(
                formatLocalTime(props.now + msUntilNextUtcDay(props.now)),
              )}
            </span>
          </dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-text">{dailyCopy.completed}</dt>
          <dd
            class="text-2xl font-semibold text-text"
            data-testid="stats-daily-total"
          >
            {days().length}
          </dd>
        </div>
        <div class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
          <dt class="text-sm text-text">{dailyCopy.streak}</dt>
          <dd
            class="text-2xl font-semibold text-text"
            data-testid="stats-daily-streak"
          >
            {dailyCopy.days(dailyStreak(days(), today()))}
          </dd>
          <dd class="text-sm text-text">{dailyCopy.streakHint}</dd>
        </div>
      </dl>
    </section>
  );
}
