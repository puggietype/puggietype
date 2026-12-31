import { createKeyHold } from "@tanstack/solid-hotkeys";
import { JSXElement, onCleanup, onMount, Show } from "solid-js";

import { getConfig } from "../../../../config/store";
import { isDailyActive } from "../../../../daily/controller";
import { lastDailyRun } from "../../../../daily/session";
import { isInputElementFocused } from "../../../../input/input-element";
import { isFlagEnabled } from "../../../../multiplayer/feature-flags";
import { inRace, onRaceResults } from "../../../../multiplayer/store";
import { getIsScreenshotting } from "../../../../states/core";
import { showModal } from "../../../../states/modals";
import { showNoticeNotification } from "../../../../states/notifications";
import { getLastResult, getResultVisible } from "../../../../states/test";
import { statsEnabled } from "../../../../stats/enabled";
import {
  RACE_AGAIN_SHORTCUT,
  raceAgainOffered,
  repeatButtonLabel,
  shouldHandleRaceAgainKey,
} from "../../../../test/race-again";
import {
  captureAndCopyToClipboard,
  captureAndDownload,
} from "../../../../test/screenshot";
import { repeatTest, restart } from "../../../../test/test-logic";
import { toggleResultWords } from "../../../../test/words-history";
import { FaObject } from "../../../../types/font-awesome";
import { cn } from "../../../../utils/cn";
import { isAnyPopupVisible } from "../../../../utils/misc";
import { buildBalloonHtmlProperties } from "../../../common/Balloon";
import { Fa } from "../../../common/Fa";
import { toggleReplayDisplay } from "./replay";
import { resultCardAvailable } from "./result-card/availability";
import { RESULT_CARD_BUTTON_ID } from "./result-card/ids";

export function ResultButtons(props: { glarses: boolean }): JSXElement {
  const isShiftHeld = createKeyHold("Shift");
  const raceAgain = (): boolean =>
    raceAgainOffered({
      flag: isFlagEnabled("raceAgain"),
      mode: getLastResult()?.mode ?? "",
      inMultiplayer: inRace() || onRaceResults(),
      // the daily banner has its own try again: keep the old Repeat test
      daily:
        isDailyActive() ||
        (lastDailyRun()?.t ?? -1) === getLastResult()?.timestamp,
    });
  // not offered: exactly the classes from before the feature (2-col phones).
  // Offered, phones (6-col grid): the labelled "Race this again" gets a full
  // row so it stays on one line; the 3 icon buttons then share a row (or 1)
  const wide = (): string =>
    raceAgain() ? "max-sm:col-span-6" : "max-sm:col-span-2";
  const iconSpan = (): string | undefined =>
    raceAgain() ? "max-sm:col-span-2" : undefined;

  // Alt+R / Option+R (e.code: Option+R types a character on macOS)
  onMount(() => {
    const onKeyDown = (e: KeyboardEvent): void => {
      if (
        !shouldHandleRaceAgainKey(e, {
          offered: raceAgain() && getResultVisible(),
          popupOpen: isAnyPopupVisible(),
          wordsInputFocused: isInputElementFocused(),
        })
      ) {
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      repeatTest();
    };
    document.addEventListener("keydown", onKeyDown);
    onCleanup(() => document.removeEventListener("keydown", onKeyDown));
  });

  return (
    <>
      <div
        id="resultButtonsPrefocusTarget"
        class="focus:outline-none focus-visible:outline-none"
        tabIndex="-1"
      ></div>
      <div
        class={cn(
          // offered, sm+: wrapping flex row; labels never wrap. All one-line
          // widths at gap-4 (1058px) overflow the 1024px row at 1280, so
          // gap-x-2 (1010px) keeps one row there and narrower widths wrap
          // whole buttons instead of squeezing "Race this again" onto 2 lines
          raceAgain()
            ? "flex flex-wrap justify-center gap-x-2 gap-y-4 max-sm:grid max-sm:grid-flow-row max-sm:grid-cols-6 max-sm:gap-4 md:col-span-2"
            : "grid grid-flow-col justify-center gap-4 max-sm:grid-flow-row max-sm:grid-cols-2 md:col-span-2",
          getIsScreenshotting() && "hidden",
        )}
      >
        <ResultButton
          data-ui-element="restartTestButton"
          class={wide()}
          text="Next test"
          fa={{ icon: "fa-chevron-right" }}
          onClick={() => {
            void restart();
          }}
        />
        {/* raceAgain flag: "Race this again" (Alt+R) for solo quote/words/time */}
        <ResultButton
          data-ui-element="restartTestButtonWithSameWordset"
          class={raceAgain() ? "max-sm:col-span-6" : undefined}
          text={repeatButtonLabel(raceAgain()).text}
          label={repeatButtonLabel(raceAgain()).label}
          shortcut={raceAgain() ? RACE_AGAIN_SHORTCUT : undefined}
          fa={{ icon: "fa-sync-alt" }}
          onClick={() => {
            repeatTest();
          }}
        />
        <ResultButton
          id="practiseWordsButton"
          class={
            raceAgain() && props.glarses ? "max-sm:col-span-6" : iconSpan()
          }
          text="Practice words"
          fa={{ icon: "fa-exclamation-triangle" }}
          onClick={() => {
            if (getConfig.mode === "zen") {
              showNoticeNotification(
                "Practice words is unsupported in zen mode",
              );
              return;
            }
            showModal("PractiseWords");
          }}
        />
        <Show when={!props.glarses}>
          <ResultButton
            id="showWordHistoryButton"
            class={iconSpan()}
            text="Toggle words history"
            fa={{ icon: "fa-align-left" }}
            onClick={() => toggleResultWords()}
          />
          <ResultButton
            id="watchReplayButton"
            class={iconSpan()}
            text="Watch replay"
            fa={{ icon: "fa-backward" }}
            onClick={toggleReplayDisplay}
          />
          {/* when a card is offered, the page screenshot stays a command-line action */}
          <Show when={!resultCardAvailable()}>
            <ResultButton
              id="saveScreenshotButton"
              class={wide()}
              text={"Copy screenshot to clipboard\n(shift click to download)"}
              fa={
                isShiftHeld()
                  ? { icon: "fa-download" }
                  : { icon: "fa-image", variant: "regular" }
              }
              onClick={(event) => {
                if (event.shiftKey) {
                  void captureAndDownload();
                } else {
                  void captureAndCopyToClipboard();
                }
              }}
            />
          </Show>
        </Show>
        <Show when={!props.glarses && resultCardAvailable()}>
          <ResultButton
            id={RESULT_CARD_BUTTON_ID}
            class={wide()}
            text="Share card"
            label="Share card"
            fa={{ icon: "fa-share-alt" }}
            onClick={() => showModal("ResultCard")}
          />
        </Show>
        {/* personalStats flag; hidden in the kids flow */}
        <Show when={statsEnabled()}>
          <a
            href="/stats"
            router-link=""
            class={cn(
              "text inline-flex items-center gap-[0.5em] px-[2em] py-[1em]",
              wide(),
            )}
            data-testid="result-view-stats"
          >
            <Fa icon="fa-chart-line" fixedWidth />
            <span class="whitespace-nowrap">view stats</span>
          </a>
        </Show>
      </div>
    </>
  );
}

function ResultButton(props: {
  id?: string;
  class?: string;
  /** balloon text; with `label`, a title tooltip instead (keeps the label as the name) */
  text: string;
  /** visible text next to the icon (the balloon is not the only label) */
  label?: string;
  /** aria-keyshortcuts, e.g. "Alt+R" */
  shortcut?: string;
  fa: FaObject;
  onClick: (event: MouseEvent) => void;
  "data-ui-element"?: string;
}): JSXElement {
  return (
    <button
      type="button"
      class={cn(
        "text inline-flex items-center gap-[0.5em] px-[2em] py-[1em]",
        props.class,
      )}
      id={props.id}
      data-ui-element={props["data-ui-element"]}
      {...(props.label === undefined
        ? buildBalloonHtmlProperties({
            text: props.text,
            position: "down",
            break: props.text.includes("\n"),
          })
        : props.text !== props.label
          ? { title: props.text }
          : {})}
      aria-keyshortcuts={props.shortcut}
      onClick={(event) => props.onClick(event)}
    >
      <Fa {...props.fa} fixedWidth />
      <Show when={props.label}>
        {(label) => <span class="whitespace-nowrap">{label()}</span>}
      </Show>
    </button>
  );
}
