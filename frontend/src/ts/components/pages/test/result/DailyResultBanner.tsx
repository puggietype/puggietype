import { JSXElement, Show } from "solid-js";

import { createNow } from "../../../../daily/clock";
import { leaveDaily, playTodaysDaily } from "../../../../daily/controller";
import { dailyCopy } from "../../../../daily/copy";
import { formatDailyBest } from "../../../../daily/derive";
import { formatUtcDayLabel, utcDay } from "../../../../daily/picker";
import {
  DailyRun,
  getDailyStatus,
  keepDailyStats,
} from "../../../../daily/session";
import { selfPillText } from "../../../../multiplayer/self-highlight";
import { getTheme } from "../../../../states/theme";
import { statsEnabled } from "../../../../stats/enabled";
import { isStatsOptIn } from "../../../../stats/opt-in";
import { restart } from "../../../../test/test-logic";
import { Button } from "../../../common/Button";
import { NextDaily } from "../NextDaily";

export const DAILY_SESSION_COPY = dailyCopy.session;

const BUTTON = "min-h-11 px-3";

/** the daily challenge summary on the result screen */
export function DailyResultBanner(props: { run: DailyRun }): JSXElement {
  const now = createNow();
  const status = () => getDailyStatus(props.run.day);
  const rolledOver = () => props.run.day !== utcDay(now());
  return (
    <section
      class="mb-4 grid gap-2 rounded-lg bg-sub-alt px-3 py-2 text-sm text-text sm:px-4 sm:py-3"
      aria-labelledby="daily-result-title"
      data-testid="daily-result"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 id="daily-result-title" class="text-base font-semibold">
          <span class="whitespace-nowrap">{dailyCopy.title} ·</span>{" "}
          <span class="whitespace-nowrap">
            {formatUtcDayLabel(props.run.day)}
          </span>
        </h2>
        <span data-testid="daily-result-attempt">
          {dailyCopy.attempt(props.run.attempt)}
        </span>
        <Show when={props.run.newBest}>
          <span
            // theme bg where it reads on main (default themes), else text/black/white
            class="rounded bg-main px-2 text-(--pill-on-main-text)"
            style={{ "--pill-on-main-text": selfPillText(getTheme()) }}
            data-testid="daily-result-new-best"
          >
            {dailyCopy.newBest}
          </span>
        </Show>
      </div>
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Show when={status().best}>
          {(best) => (
            <span>
              {dailyCopy.bestToday}{" "}
              <span class="font-semibold" data-testid="daily-result-best">
                {formatDailyBest(best())}
              </span>
            </span>
          )}
        </Show>
        <Show
          when={rolledOver()}
          fallback={
            <span data-testid="daily-result-next">
              <NextDaily nowMs={now()} />
            </span>
          }
        >
          <span role="status" data-testid="daily-result-rollover">
            {dailyCopy.ready}
          </span>
        </Show>
      </div>
      <Show when={statsEnabled() && !isStatsOptIn()}>
        <div
          class="flex flex-wrap items-center gap-x-3 gap-y-1"
          data-testid="daily-result-session"
        >
          <p>{DAILY_SESSION_COPY}</p>
          <Button
            class={BUTTON}
            text={dailyCopy.keepStats}
            dataset={{ "data-testid": "daily-result-keep" }}
            onClick={() => keepDailyStats()}
          />
        </div>
      </Show>
      <div class="flex flex-wrap gap-2">
        <Show when={rolledOver()}>
          <Button
            class={BUTTON}
            text={dailyCopy.playNew}
            fa={{ icon: "fa-calendar-day" }}
            dataset={{ "data-testid": "daily-result-play-new" }}
            onClick={() => playTodaysDaily()}
          />
        </Show>
        <Button
          class={BUTTON}
          text={dailyCopy.tryAgain}
          fa={{ icon: "fa-redo-alt" }}
          dataset={{ "data-testid": "daily-result-retry" }}
          onClick={() => void restart()}
        />
        <Button
          class={BUTTON}
          text={dailyCopy.leave}
          dataset={{ "data-testid": "daily-result-leave" }}
          onClick={() => leaveDaily({ restart: true })}
        />
      </div>
    </section>
  );
}
