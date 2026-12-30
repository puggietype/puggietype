import { For, JSXElement, Show } from "solid-js";

import { BADGES, FULL_TEST_NOTE } from "../../../progress/badges";
import { progressCopy } from "../../../progress/copy";
import { levelProgress } from "../../../progress/levels";
import { currentProgress } from "../../../progress/progress";
import { StatsStore } from "../../../stats/store";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { H2 } from "../../common/Headers";

/** /stats: level from lifetime tests and the badge grid (read only) */
export function StatsProgress(props: {
  store: StatsStore;
  now: number;
}): JSXElement {
  // worked out on the fly for data saved before progress existed: no write
  const progress = () => currentProgress(props.store, props.now);
  const level = () => levelProgress(progress().tests);
  const next = (): number => level().level + 1;
  const fillPercent = (): number =>
    level().needed > 0
      ? Math.min(100, (level().done / level().needed) * 100)
      : 0;
  const earnedCount = (): number =>
    BADGES.filter((b) => progress().badges[b.id] !== undefined).length;
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-progress-title"
      data-testid="stats-progress"
    >
      <H2
        id="stats-progress-title"
        text={progressCopy.title}
        fa={{ icon: "fa-award" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <div class="grid gap-2 rounded-lg bg-sub-alt p-3 text-text">
        <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span
            class="text-2xl font-semibold"
            data-testid="stats-progress-level"
          >
            {progressCopy.level(level().level)}
          </span>
          <span class="text-sm" data-testid="stats-progress-tests">
            {progressCopy.tests(level().tests)}
          </span>
        </div>
        <div
          class="h-2 w-full overflow-hidden rounded-full bg-bg"
          role="progressbar"
          aria-label={progressCopy.barLabel(next())}
          aria-valuemin={0}
          aria-valuemax={level().needed}
          aria-valuenow={level().done}
          aria-valuetext={progressCopy.toNext(
            level().done,
            level().needed,
            next(),
          )}
          data-testid="stats-progress-bar"
        >
          <div
            class="h-full rounded-full bg-text motion-safe:transition-[width]"
            style={{ width: `${fillPercent()}%` }}
          ></div>
        </div>
        <span class="text-sm" data-testid="stats-progress-next">
          {progressCopy.toNext(level().done, level().needed, next())}
        </span>
      </div>
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 id="stats-badges-title" class="text-base text-text">
          {progressCopy.badges}
        </h3>
        <span class="text-sm text-text" data-testid="stats-badges-count">
          {progressCopy.badgesCount(earnedCount(), BADGES.length)}
        </span>
      </div>
      <ul
        class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        aria-labelledby="stats-badges-title"
        data-testid="stats-badges"
      >
        <For each={BADGES}>
          {(badge) => {
            const earned = (): boolean =>
              progress().badges[badge.id] !== undefined;
            return (
              <li
                class={cn(
                  "grid grid-cols-[auto_1fr] items-start gap-x-3 gap-y-1 rounded-lg border-2 bg-sub-alt p-3 text-text",
                  earned()
                    ? "border-solid border-text"
                    : "border-solid border-transparent",
                )}
                data-testid={`stats-badge-${badge.id}`}
                data-earned={earned() ? "true" : "false"}
              >
                <span
                  class={cn(
                    "row-span-3 pt-0.5 text-xl",
                    earned() ? "text-main" : "text-sub",
                  )}
                  aria-hidden="true"
                >
                  <Fa icon={badge.icon} fixedWidth />
                </span>
                <span class="font-semibold break-words">{badge.name}</span>
                <span class="text-sm break-words">{badge.requirement}</span>
                <span class="text-sm">
                  <Show
                    when={earned()}
                    fallback={
                      <>
                        <span aria-hidden="true">
                          <Fa icon="fa-lock" class="mr-1" />
                        </span>
                        {progressCopy.locked}
                      </>
                    }
                  >
                    <span aria-hidden="true">
                      <Fa icon="fa-check" class="mr-1" />
                    </span>
                    {progressCopy.earned}
                  </Show>
                </span>
              </li>
            );
          }}
        </For>
      </ul>
      <p class="text-sm text-text">{FULL_TEST_NOTE}</p>
    </section>
  );
}
