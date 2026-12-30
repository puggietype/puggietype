import { ComponentProps, For, JSXElement, Show } from "solid-js";

import { configMetadata } from "../../../config/metadata";
import { setConfig, setQuoteLengthAll } from "../../../config/setters";
import { getConfig } from "../../../config/store";
import {
  enterDaily,
  isDailyActive,
  isDailyAvailable,
  leaveDaily,
} from "../../../daily/controller";
import { restartTestEvent } from "../../../events/test";
import { createEffectOn } from "../../../hooks/effects";
import { useRefWithUtils } from "../../../hooks/useRefWithUtils";
import { selfPillText } from "../../../multiplayer/self-highlight";
import { isAuthenticated } from "../../../states/core";
import { showModal } from "../../../states/modals";
import {
  getResultVisible,
  getFocus,
  isTestRestarting,
} from "../../../states/test";
import { getTheme } from "../../../states/theme";
import { FaObject } from "../../../types/font-awesome";
import { areUnsortedArraysEqual } from "../../../utils/arrays";
import { cn } from "../../../utils/cn";
import { Anime, AnimeShow } from "../../common/anime";
import { Button } from "../../common/Button";

const variables = cn(
  "[--card-gap:0.25em] [--font-size:0.5em] [--horizontal-padding:0.4em] [--vertical-padding:0.5rem]",
  "md:[--card-gap:1em] md:[--font-size:0.6em] md:[--horizontal-padding:0.45em] md:[--vertical-padding:0.75rem]",
  "lg:[--card-gap:1em] lg:[--font-size:0.75em] lg:[--horizontal-padding:0.5em] lg:[--vertical-padding:0.75rem]",
  "xl:[--card-gap:2em] xl:[--font-size:0.75em] xl:[--horizontal-padding:1em] xl:[--vertical-padding:0.75rem]",
);
const buttonClass = "px-(--horizontal-padding) py-(--vertical-padding)";
const cardClass =
  "card rounded-(--roundness) bg-sub-alt px-(--horizontal-padding)";
const durationMs = 250;

export function TestConfig(): JSXElement {
  return (
    <>
      <div
        class={cn(
          variables,
          "group relative mb-8 hidden w-max grid-cols-[1fr_auto_1fr] justify-center place-self-center [font-size:var(--font-size)] md:grid",
          "mx-auto transition-opacity duration-125",
          getFocus() || getResultVisible()
            ? "pointer-events-none opacity-0"
            : "",
        )}
        data-ui-element="testConfig"
      >
        <PuncAndNum />
        <Mode />
        <Mode2 />
      </div>
      <div
        class="mx-auto flex flex-wrap justify-center gap-2 place-self-center md:hidden"
        style={{ "--pill-on-main-text": selfPillText(getTheme()) }}
      >
        <Button
          class={mobilePillClass()}
          tabIndex={getResultVisible() ? -1 : undefined}
          ariaHidden={getResultVisible()}
          dataset={{ "data-testid": "mobile-test-settings" }}
          variant="button"
          onClick={() => {
            showModal("MobileTestConfig");
          }}
          text="test settings"
          fa={{
            icon: "fa-cog",
          }}
        />
        <Show when={isDailyAvailable()}>
          <Button
            class={mobilePillClass(isDailyActive())}
            tabIndex={getResultVisible() ? -1 : undefined}
            ariaHidden={getResultVisible()}
            ariaPressed={isDailyActive()}
            active={isDailyActive()}
            dataset={{ "data-testid": "mobile-daily-toggle" }}
            variant="button"
            onClick={toggleDaily}
            text="daily"
            fa={{
              icon: "fa-calendar-day",
            }}
          />
        </Show>
      </div>
    </>
  );
}

/**
 * mobile pills: muted text; an active pill (bg-main) uses selfPillText via
 * --pill-on-main-text: the theme bg where it reads on main, else text/black/white
 */
export function mobilePillClass(active = false): string {
  return cn(
    "flex px-4 py-2 transition-opacity duration-125",
    active ? "[--themable-button-text:var(--pill-on-main-text)]" : "text-sub",
    getResultVisible() ? "pointer-events-none opacity-0" : "",
  );
}

function toggleDaily(): void {
  if (isTestRestarting()) return;
  if (isDailyActive()) leaveDaily({ restart: true });
  else enterDaily();
}

function TCButton(props: {
  class?: string;
  fa?: FaObject;
  text?: string;
  ariaLabel?: string;
  ariaPressed?: boolean;
  dataset?: Record<string, string>;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}): JSXElement {
  return (
    <Button
      variant="text"
      class={cn(buttonClass, props.class)}
      fa={props.fa ? { ...props.fa, fixedWidth: true } : undefined}
      text={props.text}
      ariaLabel={props.ariaLabel}
      ariaPressed={props.ariaPressed}
      dataset={props.dataset}
      active={props.active}
      onClick={() => {
        if (isTestRestarting()) return;
        props.onClick();
      }}
      disabled={getFocus() || getResultVisible() || props.disabled}
    />
  );
}

function PuncAndNum(): JSXElement {
  const buttons = ["punctuation", "numbers"] as const;

  return (
    <Anime
      class="mr-(--card-gap) w-max place-self-end"
      animation={{
        opacity: getConfig.mode === "zen" ? 0 : 1,
        // marginRight: getConfig.mode === "zen" ? "0" : "var(--card-gap)",
        duration: durationMs,
      }}
    >
      <AnimeShow when={getConfig.mode !== "zen"} duration={durationMs}>
        <div class={cardClass}>
          <For each={buttons}>
            {(configKey) => (
              <TCButton
                fa={configMetadata[configKey].fa}
                text={configMetadata[configKey].displayString ?? configKey}
                active={getConfig[configKey]}
                disabled={
                  getConfig.mode === "zen" || getConfig.mode === "quote"
                }
                onClick={() => {
                  setConfig(configKey, !getConfig[configKey]);
                  restartTestEvent.dispatch();
                }}
              />
            )}
          </For>
        </div>
      </AnimeShow>
    </Anime>
  );
}

function Mode(): JSXElement {
  const modeOptions = ["time", "words", "quote", "zen", "custom"] as const;

  return (
    <div class={cn("z-2", cardClass)}>
      <For each={modeOptions}>
        {(modeOption) => (
          <TCButton
            fa={
              configMetadata.mode.optionsMetadata?.[modeOption]?.fa ??
              configMetadata.mode.fa
            }
            text={
              configMetadata.mode.optionsMetadata?.[modeOption]
                ?.displayString ?? modeOption
            }
            active={getConfig.mode === modeOption && !isDailyActive()}
            onClick={() => {
              // any mode pick leaves the daily (incl. regular quotes)
              if (isDailyActive()) leaveDaily({ mode: modeOption });
              else setConfig("mode", modeOption);
              restartTestEvent.dispatch();
            }}
          />
        )}
      </For>
      <Show when={isDailyAvailable()}>
        <TCButton
          fa={{ icon: "fa-calendar-day" }}
          text="daily"
          ariaPressed={isDailyActive()}
          active={isDailyActive()}
          dataset={{ "data-testid": "daily-toggle" }}
          onClick={toggleDaily}
        />
      </Show>
    </div>
  );
}

function Mode2(): JSXElement {
  const [wrapperRef, wrapperElement] = useRefWithUtils();
  const [timeRef, timeElement] = useRefWithUtils();
  const [wordsRef, wordsElement] = useRefWithUtils();
  const [quoteRef, quoteElement] = useRefWithUtils();
  const [customRef, customElement] = useRefWithUtils();

  const sClass =
    "z-2 col-start-1 row-start-1 grid w-max place-self-start grid-flow-col ml-(--card-gap)";

  const getElements = () => {
    const time = timeElement();
    const words = wordsElement();
    const quote = quoteElement();
    const custom = customElement();
    if (!time || !words || !quote || !custom) return undefined;
    return { time, words, quote, custom };
  };

  createEffectOn(
    () => getConfig.mode,
    (mode, previousMode) => {
      const wrapperEl = wrapperElement();
      const el = getElements();
      if (!wrapperEl || !el) return;

      type Mode2Key = "time" | "words" | "quote" | "custom";
      const prev = el[previousMode as Mode2Key];
      const next = el[mode as Mode2Key];

      if (previousMode === undefined) {
        for (const e of Object.values(el)) {
          e.hide();
        }
        next?.show();
        return;
      }

      prev?.show();
      const previousWidth = prev?.getOuterWidth() ?? 0;

      next?.show();
      const newWidth = next?.getOuterWidth() ?? 0;

      void wrapperEl.promiseAnimate({
        width: [`${previousWidth}px`, `${newWidth}px`],
        duration: durationMs,
        onComplete: () => {
          wrapperEl.setStyle({
            width: "",
          });
        },
      });

      prev?.show()?.animate({
        opacity: [1, 0],
        duration: durationMs,
        onComplete: () => prev?.hide(),
      });

      next?.show()?.animate({
        opacity: [0, 1],
        duration: durationMs,
      });
    },
  );

  return (
    <div class="relative grid w-max" ref={wrapperRef}>
      {/* hidden during the daily: no quote length applies to it */}
      <Anime
        class={cn("grid", isDailyActive() && "pointer-events-none")}
        animation={{
          opacity: getConfig.mode === "zen" || isDailyActive() ? 0 : 1,
          // marginLeft:
          // getConfig.mode === "zen" ? "calc(-1*var(--card-gap))" : "0",
          duration: durationMs,
        }}
      >
        {/* contents: the cards stay grid items of the Anime wrapper */}
        <div
          class="contents"
          inert={isDailyActive()}
          aria-hidden={isDailyActive() ? "true" : undefined}
          data-testid="test-config-mode2"
        >
          <Mode2Time class={cn(cardClass, sClass)} ref={timeRef} />
          <Mode2Words class={cn(cardClass, sClass)} ref={wordsRef} />
          <Mode2Quote class={cn(cardClass, sClass)} ref={quoteRef} />
          <Mode2Custom class={cn(cardClass, sClass)} ref={customRef} />
        </div>
      </Anime>
      <TCButton
        class={
          "pointer-events-none absolute right-0 self-center px-(--horizontal-padding) opacity-0 transition-[margin-right,background-color,opacity] duration-125 group-hover:pointer-events-auto group-hover:mr-[calc((1.25em+(var(--horizontal-padding)*2))*-1)] group-hover:opacity-100 hover:mr-[calc((1.25em+(var(--horizontal-padding)*2))*-1)] hover:opacity-100"
        }
        fa={{ icon: "fa-share" }}
        ariaLabel="share test settings"
        onClick={() => showModal("ShareTestSettings")}
      />
    </div>
  );
}

function Mode2Time(props: ComponentProps<"div">): JSXElement {
  const times = [15, 30, 60, 120] as const;

  return (
    <div {...props}>
      <For each={times}>
        {(time) => (
          <TCButton
            text={`${time}`}
            active={getConfig.time === time}
            onClick={() => {
              setConfig("time", time);
              restartTestEvent.dispatch();
            }}
          />
        )}
      </For>
      <TCButton
        active={!times.includes(getConfig.time as (typeof times)[number])}
        fa={{
          icon: "fa-tools",
        }}
        ariaLabel="custom test duration"
        onClick={() => {
          showModal("TestDuration");
        }}
      />
    </div>
  );
}

function Mode2Words(props: ComponentProps<"div">): JSXElement {
  const wordCounts = [10, 25, 50, 100] as const;

  return (
    <div {...props}>
      <For each={wordCounts}>
        {(count) => (
          <TCButton
            text={`${count}`}
            active={getConfig.words === count}
            onClick={() => {
              setConfig("words", count);
              restartTestEvent.dispatch();
            }}
          />
        )}
      </For>
      <TCButton
        active={
          !wordCounts.includes(getConfig.words as (typeof wordCounts)[number])
        }
        fa={{
          icon: "fa-tools",
        }}
        ariaLabel="custom word amount"
        onClick={() => {
          showModal("CustomWordAmount");
        }}
      />
    </div>
  );
}

function Mode2Quote(props: ComponentProps<"div">): JSXElement {
  const quoteLengths = [
    { text: "short", length: 0 },
    { text: "medium", length: 1 },
    { text: "long", length: 2 },
    { text: "thicc", length: 3 },
  ] as const;

  return (
    <div {...props}>
      <TCButton
        text="all"
        active={
          !isDailyActive() &&
          areUnsortedArraysEqual(getConfig.quoteLength, [0, 1, 2, 3])
        }
        onClick={() => {
          setQuoteLengthAll();
          restartTestEvent.dispatch();
        }}
      />
      <For each={quoteLengths}>
        {({ text, length }) => (
          <TCButton
            text={text}
            active={
              !isDailyActive() &&
              areUnsortedArraysEqual(getConfig.quoteLength, [length])
            }
            onClick={() => {
              setConfig("quoteLength", [length]);
              restartTestEvent.dispatch();
            }}
          />
        )}
      </For>
      <Show when={isAuthenticated()}>
        <TCButton
          fa={{
            icon: "fa-heart",
          }}
          active={areUnsortedArraysEqual(getConfig.quoteLength, [-3])}
          onClick={() => {
            setConfig("quoteLength", [-3]);
            restartTestEvent.dispatch();
          }}
        />
      </Show>
      <TCButton
        fa={{
          icon: "fa-search",
        }}
        ariaLabel="search quotes"
        active={areUnsortedArraysEqual(getConfig.quoteLength, [-2])}
        onClick={() => {
          showModal("QuoteSearch");
        }}
      />
    </div>
  );
}

function Mode2Custom(props: ComponentProps<"div">): JSXElement {
  return (
    <div {...props}>
      <TCButton
        text="change"
        onClick={() => {
          showModal("CustomText");
        }}
      />
    </div>
  );
}
