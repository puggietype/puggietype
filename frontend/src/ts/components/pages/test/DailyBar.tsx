import { JSXElement, Show } from "solid-js";

import { createNow } from "../../../daily/clock";
import {
  getDailyDay,
  isDailyActive,
  leaveDaily,
  playTodaysDaily,
} from "../../../daily/controller";
import { dailyCopy } from "../../../daily/copy";
import { formatDailyBest } from "../../../daily/derive";
import { formatUtcDayLabel, utcDay } from "../../../daily/picker";
import { getDailyStatus } from "../../../daily/session";
import { getFocus, getResultVisible } from "../../../states/test";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";
import { NextDaily } from "./NextDaily";

/** compact bar above the words while the daily challenge is on */
export function DailyBar(): JSXElement {
  return (
    <Show when={isDailyActive() && !getResultVisible()}>
      <DailyBarInner />
    </Show>
  );
}

function DailyBarInner(): JSXElement {
  const now = createNow();
  const status = () => getDailyStatus(getDailyDay());
  const rolledOver = () => getDailyDay() !== utcDay(now());
  return (
    <section
      class={cn(
        "content mx-auto mb-4 flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-lg bg-sub-alt px-3 py-2 text-center text-sm text-text",
        "transition-opacity duration-125",
        getFocus() ? "pointer-events-none opacity-0" : "",
      )}
      aria-label={dailyCopy.title}
      data-testid="daily-bar"
    >
      <span class="font-semibold">{dailyCopy.title}</span>
      <span class="whitespace-nowrap" data-testid="daily-bar-date">
        {formatUtcDayLabel(getDailyDay())}
      </span>
      <Show when={status().best}>
        {(best) => (
          <span class="whitespace-nowrap" data-testid="daily-bar-best">
            {dailyCopy.bestToday} {formatDailyBest(best())}
          </span>
        )}
      </Show>
      <Show
        when={rolledOver()}
        fallback={
          <span data-testid="daily-bar-next">
            <NextDaily nowMs={now()} />
          </span>
        }
      >
        <span role="status">{dailyCopy.ready}</span>
        <Button
          variant="text"
          class="min-h-11 px-2 text-text underline"
          text={dailyCopy.playNew}
          tabIndex={getFocus() ? -1 : undefined}
          dataset={{ "data-testid": "daily-bar-play-new" }}
          onClick={() => playTodaysDaily()}
        />
      </Show>
      <Button
        variant="text"
        class="min-h-11 px-2 text-text underline"
        text={dailyCopy.leave}
        tabIndex={getFocus() ? -1 : undefined}
        dataset={{ "data-testid": "daily-bar-leave" }}
        onClick={() => leaveDaily({ restart: true })}
      />
    </section>
  );
}
