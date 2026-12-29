import { JSXElement, Show } from "solid-js";

import { createNow } from "../../../daily/clock";
import {
  getDailyDay,
  isDailyActive,
  leaveDaily,
  playTodaysDaily,
} from "../../../daily/controller";
import { formatDailyBest } from "../../../daily/derive";
import {
  formatCountdown,
  formatUtcDayLabel,
  msUntilNextUtcDay,
  utcDay,
} from "../../../daily/picker";
import { getDailyStatus } from "../../../daily/session";
import { getFocus, getResultVisible } from "../../../states/test";
import { cn } from "../../../utils/cn";
import { Button } from "../../common/Button";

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
        "content mx-auto mb-4 flex max-w-full flex-wrap items-center justify-center gap-x-4 gap-y-1 rounded-lg bg-sub-alt px-3 py-2 text-sm text-sub",
        "transition-opacity duration-125",
        getFocus() ? "pointer-events-none opacity-0" : "",
      )}
      aria-label="Daily Challenge"
      data-testid="daily-bar"
    >
      <span class="text-main">Daily Challenge</span>
      <span data-testid="daily-bar-date">
        {formatUtcDayLabel(getDailyDay())}
      </span>
      <Show when={status().best}>
        {(best) => (
          <span data-testid="daily-bar-best">
            Best today: {formatDailyBest(best())}
          </span>
        )}
      </Show>
      <Show
        when={rolledOver()}
        fallback={
          <span data-testid="daily-bar-next">
            Next in {formatCountdown(msUntilNextUtcDay(now()))}
          </span>
        }
      >
        <span role="status">A new daily challenge is ready</span>
        <Button
          variant="text"
          class="min-h-11 px-2"
          text="Play new daily"
          tabIndex={getFocus() ? -1 : undefined}
          dataset={{ "data-testid": "daily-bar-play-new" }}
          onClick={() => playTodaysDaily()}
        />
      </Show>
      <Button
        variant="text"
        class="min-h-11 px-2"
        text="Leave daily"
        tabIndex={getFocus() ? -1 : undefined}
        dataset={{ "data-testid": "daily-bar-leave" }}
        onClick={() => leaveDaily({ restart: true })}
      />
    </section>
  );
}
