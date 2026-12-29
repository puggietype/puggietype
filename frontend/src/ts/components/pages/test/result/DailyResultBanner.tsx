import { JSXElement, Show } from "solid-js";

import { createNow } from "../../../../daily/clock";
import { leaveDaily, playTodaysDaily } from "../../../../daily/controller";
import { formatDailyBest } from "../../../../daily/derive";
import {
  formatCountdown,
  formatUtcDayLabel,
  msUntilNextUtcDay,
  utcDay,
} from "../../../../daily/picker";
import {
  DailyRun,
  getDailyStatus,
  keepDailyStats,
} from "../../../../daily/session";
import { statsEnabled } from "../../../../stats/enabled";
import { isStatsOptIn } from "../../../../stats/opt-in";
import { restart } from "../../../../test/test-logic";
import { Button } from "../../../common/Button";

export const DAILY_SESSION_COPY =
  "Saved for this session only. Keep stats on this device to save your daily bests and streak.";

/** the daily challenge summary on the result screen */
export function DailyResultBanner(props: { run: DailyRun }): JSXElement {
  const now = createNow();
  const status = () => getDailyStatus(props.run.day);
  const rolledOver = () => props.run.day !== utcDay(now());
  return (
    <section
      class="mb-4 grid gap-3 rounded-lg bg-sub-alt p-4 text-sub"
      aria-labelledby="daily-result-title"
      data-testid="daily-result"
    >
      <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 id="daily-result-title" class="text-lg text-main">
          Daily Challenge · {formatUtcDayLabel(props.run.day)}
        </h2>
        <span data-testid="daily-result-attempt">
          Attempt {props.run.attempt}
        </span>
        <Show when={props.run.newBest}>
          <span
            class="rounded bg-main px-2 text-sm text-bg"
            data-testid="daily-result-new-best"
          >
            New best today!
          </span>
        </Show>
      </div>
      <dl class="flex flex-wrap gap-x-6 gap-y-1">
        <Show when={status().best}>
          {(best) => (
            <div class="flex gap-2">
              <dt>Best today</dt>
              <dd class="text-main" data-testid="daily-result-best">
                {formatDailyBest(best())}
              </dd>
            </div>
          )}
        </Show>
        <div class="flex gap-2">
          <dt>Attempts</dt>
          <dd class="text-main">{status().attempts}</dd>
        </div>
        <Show when={!rolledOver()}>
          <div class="flex gap-2">
            <dt>Next daily in</dt>
            <dd class="text-main">
              {formatCountdown(msUntilNextUtcDay(now()))}
            </dd>
          </div>
        </Show>
      </dl>
      <Show when={rolledOver()}>
        <p role="status" data-testid="daily-result-rollover">
          A new daily challenge is ready.
        </p>
      </Show>
      <Show when={statsEnabled() && !isStatsOptIn()}>
        <div
          class="flex flex-wrap items-center gap-x-4 gap-y-2"
          data-testid="daily-result-session"
        >
          <p>{DAILY_SESSION_COPY}</p>
          <Button
            class="min-h-11 px-4"
            text="Keep stats"
            dataset={{ "data-testid": "daily-result-keep" }}
            onClick={() => keepDailyStats()}
          />
        </div>
      </Show>
      <div class="flex flex-wrap gap-2">
        <Show when={rolledOver()}>
          <Button
            class="min-h-11 px-4"
            text="Play new daily"
            fa={{ icon: "fa-calendar-day" }}
            dataset={{ "data-testid": "daily-result-play-new" }}
            onClick={() => playTodaysDaily()}
          />
        </Show>
        <Button
          class="min-h-11 px-4"
          text="Try again"
          fa={{ icon: "fa-redo-alt" }}
          dataset={{ "data-testid": "daily-result-retry" }}
          onClick={() => void restart()}
        />
        <Button
          class="min-h-11 px-4"
          text="Leave daily"
          dataset={{ "data-testid": "daily-result-leave" }}
          onClick={() => leaveDaily({ restart: true })}
        />
      </div>
    </section>
  );
}
