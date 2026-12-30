import { JSXElement } from "solid-js";

import { progressCopy } from "../../../progress/copy";
import { levelProgress } from "../../../progress/levels";
import { LifetimeProgress } from "../../../progress/progress";
import { H2 } from "../../common/Headers";

/** /stats: compact level card from lifetime tests (read only) */
export function StatsProgress(props: {
  progress: LifetimeProgress;
}): JSXElement {
  const level = () => levelProgress(props.progress.tests);
  const next = (): number => level().level + 1;
  const fillPercent = (): number =>
    level().needed > 0
      ? Math.min(100, (level().done / level().needed) * 100)
      : 0;
  return (
    <section
      class="grid gap-2"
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
            class="text-xl font-semibold"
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
    </section>
  );
}
