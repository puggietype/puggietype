import {
  createMemo,
  JSXElement,
  lazy,
  onCleanup,
  onMount,
  Show,
  Suspense,
} from "solid-js";

import { getAdProvider, noopAdProvider } from "../../../../ads/provider";
import { getConfig } from "../../../../config/store";
import { lastDailyRun } from "../../../../daily/session";
import { isAuthAvailable } from "../../../../firebase";
import { useRefWithUtils } from "../../../../hooks/useRefWithUtils";
import { isAgeConfirmed } from "../../../../multiplayer/age-gate";
import { isFlagEnabled } from "../../../../multiplayer/feature-flags";
import { MULTIPLAYER_ENABLED } from "../../../../multiplayer/flags";
import { hasGain } from "../../../../progress/progress";
import { lastProgressGain, progressEnabled } from "../../../../progress/state";
import { getIsScreenshotting, isAuthenticated } from "../../../../states/core";
import { getGlarsesMode } from "../../../../states/glarses-mode";
import { resultState } from "../../../../states/result";
import {
  getLastEventLog,
  getLastResult,
  isTestInvalid,
} from "../../../../states/test";
import { isStatsOptIn } from "../../../../stats/opt-in";
import { lastRaceAgainComparison } from "../../../../test/race-again";
import { restart, retrySavingResult } from "../../../../test/test-logic";
import { setResultElement } from "../../../../test/test-ui";
import { cn } from "../../../../utils/cn";
import {
  applyReducedMotion,
  scrollToCenterOrTop,
} from "../../../../utils/misc";
import { Button } from "../../../common/Button";
import { Fa } from "../../../common/Fa";
import { DailyResultBanner } from "./DailyResultBanner";
import { ProgressResultNote } from "./ProgressResultNote";
import { RaceAgainComparison } from "./RaceAgainComparison";
import { ResultButtons } from "./ResultButtons";
import { ResultGuidePrompt } from "./ResultGuidePrompt";
import { ResultMainStats } from "./ResultMainStats";
import { ResultReplay } from "./ResultReplay";
import { ResultSecondaryStats } from "./ResultSecondaryStats";
import { ResultWatermark } from "./ResultWatermark";
import { ResultWordsHistory } from "./ResultWordsHistory";
import { InGameLeaderboard } from "./SoloResultScore";

// chart.js (~85 KB gzip) is only needed once a result is shown
const ResultChart = lazy(async () =>
  import("./ResultChart").then((m) => ({ default: m.ResultChart })),
);

export function TestResult(): JSXElement {
  const lastTest = createMemo(() => {
    const result = getLastResult();
    const eventLog = getLastEventLog();
    return result !== null && eventLog !== null ? { result, eventLog } : null;
  });

  const [resultRef, resultEl] = useRefWithUtils<HTMLDivElement>();
  onMount(() => {
    // learn welcome.features here, not from the nav on every page
    if (isAgeConfirmed() && MULTIPLAYER_ENABLED) {
      void import("../../../../multiplayer/race").then(({ connect }) =>
        connect(),
      );
    }
    const el = resultEl();
    if (el === undefined) return;
    // test-ui fades it out on restart
    setResultElement(el);
    onCleanup(() => setResultElement(undefined));

    void el.promiseAnimate({
      opacity: [0, 1],
      duration: applyReducedMotion(125),
    });
    scrollToCenterOrTop(el.native);
  });

  return (
    <div id="result" ref={resultRef} class={cn("content-grid full-width")}>
      <Show when={getGlarsesMode()}>
        <div class="col-span-full pb-8 text-center text-[2rem]">
          <Fa icon="fa-check" />
        </div>
      </Show>
      <Show
        when={lastTest()}
        fallback={
          <>
            <div class="mx-auto">Missing last test result data.</div>
            <Button
              class="mx-auto mt-4 w-max px-4 py-2"
              text="Restart"
              fa={{ icon: "fa-chevron-right" }}
              onClick={() => void restart()}
            />
          </>
        }
      >
        {(test) => (
          <div id="resultScreenshotTarget">
            <Show when={!getGlarsesMode()}>
              <div class={cn("mb-4 grid gap-4 md:grid-cols-[auto_1fr]")}>
                <ResultMainStats
                  result={test().result}
                  eventLog={test().eventLog}
                />
                <Suspense fallback={<div class="h-50 w-full"></div>}>
                  <ResultChart
                    result={test().result}
                    eventLog={test().eventLog}
                  />
                </Suspense>
              </div>
              <Show
                when={
                  !getIsScreenshotting() &&
                  lastDailyRun()?.t === test().result.timestamp
                    ? lastDailyRun()
                    : undefined
                }
              >
                {(run) => <DailyResultBanner run={run()} />}
              </Show>
              {/* below the main stats: never shifts them */}
              <Show
                when={(() => {
                  const gain = lastProgressGain();
                  return !getIsScreenshotting() &&
                    progressEnabled() &&
                    isStatsOptIn() &&
                    gain?.t === test().result.timestamp &&
                    hasGain(gain)
                    ? gain
                    : undefined;
                })()}
              >
                {(gain) => <ProgressResultNote gain={gain()} />}
              </Show>
              {/* raceAgain flag: never during a daily (its banner compares) */}
              <Show
                when={(() => {
                  const c = lastRaceAgainComparison();
                  return !getIsScreenshotting() &&
                    isFlagEnabled("raceAgain") &&
                    c?.t === test().result.timestamp
                    ? c
                    : undefined;
                })()}
              >
                {(c) => <RaceAgainComparison comparison={c()} />}
              </Show>
              {/* leaderboards are time and words only: no prompt for a daily */}
              <Show when={lastDailyRun()?.t !== test().result.timestamp}>
                <InGameLeaderboard
                  result={test().result}
                  invalid={isTestInvalid()}
                />
              </Show>
              <ResultSecondaryStats result={test().result} />
              <ResultWordsHistory eventLog={test().eventLog} />
              <ResultReplay />
              <RetrySavingButton />
              <LoginPrompt />
              <ResultGuidePrompt acc={test().result.acc} />
            </Show>
            <ResultButtons glarses={getGlarsesMode()} />

            <ResultWatermark />
          </div>
        )}
      </Show>
      <ResultAds />
    </div>
  );
}

function LoginPrompt(): JSXElement {
  return (
    <Show
      when={isAuthAvailable() && !isAuthenticated() && !getIsScreenshotting()}
    >
      <div class="mb-4 text-center text-sub">
        <a href="/login" router-link>
          Sign in
        </a>{" "}
        to save your result
      </div>
    </Show>
  );
}

function RetrySavingButton(): JSXElement {
  return (
    <Show when={resultState.canRetrySaving}>
      <div class="grid w-full justify-center">
        <Button
          type="button"
          class="mb-4 justify-self-center bg-error px-8 py-4 text-bg"
          id="retrySavingResultButton"
          onClick={() => {
            void retrySavingResult();
          }}
          text="Retry saving result"
          fa={{ icon: "fa-redo" }}
        />
      </div>
    </Show>
  );
}

/**
 * The ad slot is filled and cleared by the ad provider, so the markup must stay static.
 * Hidden while no provider is wired so no empty box shows.
 */
function ResultAds(): JSXElement {
  return (
    <div
      class={cn("full-width mt-4", {
        hidden:
          getIsScreenshotting() ||
          getConfig.ads === "off" ||
          getAdProvider() === noopAdProvider,
      })}
    >
      <div id="ad-result-wrapper" class="ad full-width advertisement ad-h">
        <div class="iconAndText">
          <div class="icon">
            <Fa icon="fa-ad" />
          </div>
          <div class="text textRight"></div>
        </div>
        <div id="ad-result"></div>
      </div>
    </div>
  );
}
