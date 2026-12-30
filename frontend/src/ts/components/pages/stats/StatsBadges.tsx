import { createSignal, For, JSXElement, Show } from "solid-js";

import { BADGES, BadgeDef, FULL_TEST_NOTE } from "../../../progress/badges";
import { progressCopy } from "../../../progress/copy";
import { LifetimeProgress } from "../../../progress/progress";
import { cn } from "../../../utils/cn";
import { Fa } from "../../common/Fa";
import { H2 } from "../../common/Headers";

/** locked badges shown before "show all" (the next ones to go for) */
export const NEXT_LOCKED = 3;

/**
 * /stats: badge grid (read only). Earned badges plus the next few locked
 * ones; the rest behind a "show all" toggle. Icons use the text colour (locked
 * at 70%): 3:1 or more on every theme, unlike main or sub.
 */
export function StatsBadges(props: { progress: LifetimeProgress }): JSXElement {
  const [showAll, setShowAll] = createSignal(false);
  const isEarned = (b: BadgeDef): boolean =>
    props.progress.badges[b.id] !== undefined;
  const earnedCount = (): number => BADGES.filter(isEarned).length;
  const shortList = (): BadgeDef[] => {
    let locked = 0;
    return BADGES.filter((b) => isEarned(b) || locked++ < NEXT_LOCKED);
  };
  const hidden = (): number => BADGES.length - shortList().length;
  const visible = (): readonly BadgeDef[] => (showAll() ? BADGES : shortList());
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-badges-title"
      data-testid="stats-badges-section"
    >
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <H2
          id="stats-badges-title"
          text={progressCopy.badges}
          fa={{ icon: "fa-medal" }}
          class="pb-0 text-[1.5em] text-text"
        />
        <span class="text-sm text-text" data-testid="stats-badges-count">
          {progressCopy.badgesCount(earnedCount(), BADGES.length)}
        </span>
      </div>
      <ul
        id="stats-badges"
        class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-3"
        aria-labelledby="stats-badges-title"
        data-testid="stats-badges"
      >
        <For each={visible()}>
          {(badge) => {
            const earned = (): boolean => isEarned(badge);
            return (
              <li
                class={cn(
                  "flex min-w-0 flex-col gap-1 rounded-lg border p-2 text-text sm:p-3",
                  earned()
                    ? "border-text/20 bg-sub-alt"
                    : "border-sub-alt bg-transparent",
                )}
                data-testid={`stats-badge-${badge.id}`}
                data-earned={earned() ? "true" : "false"}
              >
                <div class="flex items-center justify-between gap-2">
                  <span
                    class={cn(
                      "text-lg sm:text-xl",
                      earned() ? "text-text" : "text-text/70",
                    )}
                    aria-hidden="true"
                    data-testid="stats-badge-icon"
                  >
                    <Fa icon={badge.icon} fixedWidth />
                  </span>
                  <span class="text-xs sm:text-sm">
                    <Show
                      when={earned()}
                      fallback={
                        <>
                          <span aria-hidden="true" class="text-text/70">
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
                </div>
                <span class="text-sm font-semibold break-words sm:text-base">
                  {badge.name}
                </span>
                <span class="text-xs break-words sm:text-sm">
                  {badge.requirement}
                </span>
              </li>
            );
          }}
        </For>
      </ul>
      <Show when={hidden() > 0}>
        <div>
          <button
            type="button"
            class="min-h-11 rounded-lg px-3 text-sm text-text underline underline-offset-4"
            aria-expanded={showAll()}
            aria-controls="stats-badges"
            data-testid="stats-badges-toggle"
            onClick={() => setShowAll((v) => !v)}
          >
            {showAll()
              ? progressCopy.showFewer
              : progressCopy.showAll(BADGES.length)}
          </button>
        </div>
      </Show>
      <p class="text-sm text-text">{FULL_TEST_NOTE}</p>
    </section>
  );
}
