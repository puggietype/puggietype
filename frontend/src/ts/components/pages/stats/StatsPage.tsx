import { createMemo, createSignal, JSXElement, lazy, Show } from "solid-js";

import { refreshDailyStore } from "../../../daily/session";
import { isFlagEnabled } from "../../../multiplayer/feature-flags";
import { progressEnabled } from "../../../progress/state";
import { statsCopy } from "../../../stats/copy";
import { isStatsOptIn } from "../../../stats/opt-in";
import {
  isStatsUnreadable,
  loadProgress,
  loadStats,
} from "../../../stats/storage";
import { emptyStats, StatsStore } from "../../../stats/store";
import { Button } from "../../common/Button";
import { showResetStatsModal } from "./reset-stats-modal";
import { StartTestButton } from "./StartTestButton";
import { StatsBadges } from "./StatsBadges";
import { StatsBests } from "./StatsBests";
import { StatsChart } from "./StatsChart";
import { StatsDaily } from "./StatsDaily";
import { StatsOptIn } from "./StatsOptIn";
import { StatsProgress } from "./StatsProgress";
import { StatsRecent } from "./StatsRecent";
import { StatsStreak } from "./StatsStreak";
import { StatsTiles } from "./StatsTiles";
import { StatsWeakKeys } from "./StatsWeakKeys";

// inline so an off build drops the import (and the chunk) entirely
const AccountBests = __FEATURE_ACCOUNTS__
  ? lazy(async () => {
      const m = await import("../../../accounts/ui/StatsAccountBests");
      return { default: m.StatsAccountBests };
    })
  : undefined;

/** /stats: personal stats saved on this device (personalStats flag) */
export function StatsPage(): JSXElement {
  const [store, setStore] = createSignal<StatsStore>(loadStats());
  let headingRef: HTMLHeadingElement | undefined;
  const now = Date.now();
  const hasTests = (): boolean => store().results.length > 0;
  const [unreadable, setUnreadable] = createSignal(isStatsUnreadable());
  const showProgress = (): boolean =>
    progressEnabled() && isStatsOptIn() && hasTests();
  // read only: worked out from history when nothing is saved yet
  const progress = createMemo(() =>
    showProgress() ? loadProgress(store(), now) : undefined,
  );

  const reset = (): void => {
    showResetStatsModal(
      () => {
        setStore(emptyStats());
        setUnreadable(false);
        refreshDailyStore();
      },
      () => headingRef?.focus(),
    );
  };

  return (
    <div class="content-grid grid gap-8" data-testid="stats-page">
      <header class="grid gap-1">
        <h1
          class="text-3xl text-text outline-none"
          tabIndex={-1}
          ref={(el) => (headingRef = el)}
        >
          {statsCopy.title}
        </h1>
        <p class="text-sub">{statsCopy.note}</p>
      </header>
      <StatsOptIn />
      <Show when={!isStatsOptIn() && hasTests()}>
        <p
          class="rounded-lg bg-sub-alt p-4"
          role="status"
          data-testid="stats-off-notice"
        >
          {statsCopy.optIn.offNotice}
        </p>
      </Show>
      <Show when={isFlagEnabled("dailyChallenge") && isStatsOptIn()}>
        <StatsDaily store={store()} now={now} />
      </Show>
      <Show when={unreadable()}>
        <section
          class="grid justify-items-start gap-4 rounded-lg bg-sub-alt p-4"
          role="status"
          data-testid="stats-unreadable"
        >
          <p>{statsCopy.unreadable}</p>
          <Button
            text={statsCopy.reset.button}
            fa={{ icon: "fa-trash" }}
            class="min-h-11"
            danger
            onClick={reset}
          />
        </section>
      </Show>
      <Show
        when={hasTests()}
        fallback={
          <Show when={!unreadable()}>
            <Show
              when={isStatsOptIn()}
              fallback={
                <section
                  class="grid justify-items-start gap-4 rounded-lg bg-sub-alt p-6"
                  data-testid="stats-off-empty"
                >
                  <p>{statsCopy.optIn.offEmpty}</p>
                </section>
              }
            >
              <section
                class="grid justify-items-start gap-4 rounded-lg bg-sub-alt p-6"
                data-testid="stats-empty"
              >
                <p>{statsCopy.empty}</p>
                <StartTestButton text={statsCopy.start} />
              </section>
            </Show>
          </Show>
        }
      >
        <StatsTiles
          store={store()}
          now={now}
          streakHint={isFlagEnabled("dailyChallenge") && isStatsOptIn()}
        />
        <Show when={progress()}>{(p) => <StatsProgress progress={p()} />}</Show>
        <StatsChart
          kind="speed"
          results={store().results}
          pick={(r) => r.wpm}
        />
        <StatsChart
          kind="accuracy"
          results={store().results}
          pick={(r) => r.acc}
        />
        <div class="grid items-start gap-8 lg:grid-cols-2">
          <div class="grid gap-4">
            <StatsBests pbs={store().pbs} />
            <Show when={AccountBests}>
              {(Bests) => {
                const Component = Bests();
                return <Component />;
              }}
            </Show>
          </div>
          <div class="grid gap-8">
            <StatsStreak store={store()} now={now} />
            <StatsWeakKeys keys={store().keys} />
          </div>
        </div>
        <Show when={progress()}>{(p) => <StatsBadges progress={p()} />}</Show>
        <StatsRecent results={store().results} />
      </Show>
      <Show when={hasTests()}>
        <div>
          <Button
            text={statsCopy.reset.button}
            fa={{ icon: "fa-trash" }}
            class="min-h-11"
            danger
            onClick={reset}
            dataset={{ "data-testid": "stats-reset" }}
          />
        </div>
      </Show>
    </div>
  );
}
