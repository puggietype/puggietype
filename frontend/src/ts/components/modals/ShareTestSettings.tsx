import type {
  Config as ConfigType,
  Difficulty,
  FunboxName,
} from "@monkeytype/schemas/configs";
import type { CustomTextSettings } from "@monkeytype/schemas/results";
import type { Mode, Mode2 } from "@monkeytype/schemas/shared";

import { createForm } from "@tanstack/solid-form";
import { compressToURI } from "lz-ts";
import { createMemo, JSXElement, Show } from "solid-js";

import { getPersistentConfig } from "../../config/persistent";
import { getConfig } from "../../config/store";
import { isDailyActive } from "../../daily/controller";
import { showSuccessNotification } from "../../states/notifications";
import { getCurrentQuote, getSelectedQuoteId } from "../../states/test";
import * as CustomText from "../../test/custom-text";
import { areUnsortedArraysEqual } from "../../utils/arrays";
import { cn } from "../../utils/cn";
import { getMode2 } from "../../utils/misc";
import { capitalizeFirstLetter } from "../../utils/strings";
import { AnimatedModal } from "../common/AnimatedModal";
import { Button } from "../common/Button";
import { Fa } from "../common/Fa";
import { Checkbox } from "../ui/form/Checkbox";

type SharedTestSettings = [
  Mode | null,
  Mode2<Mode> | null,
  CustomTextSettings | null,
  boolean | null,
  boolean | null,
  string | null,
  Difficulty | null,
  FunboxName[] | null,
];

const SHARED_KEYS = [
  "mode",
  "time",
  "words",
  "quoteLength",
  "punctuation",
  "numbers",
  "language",
  "difficulty",
  "funbox",
] as const satisfies readonly (keyof ConfigType)[];

/**
 * the player's real settings, not the daily's temporary ones (like "Export
 * settings JSON"). Reactive: reruns when a shared setting or the daily changes.
 */
export function createShareConfig(): () => ConfigType {
  const config = createMemo(
    () => {
      for (const key of SHARED_KEYS) void getConfig[key];
      void isDailyActive();
      return getPersistentConfig();
    },
    undefined,
    { equals: false },
  );
  return config;
}

/**
 * the quote to share as mode2. During the daily the current quote is the
 * daily's, so only a quote the player picked (search) is known.
 */
export function getShareQuote(config: ConfigType): { id: number } | null {
  if (!isDailyActive()) return getCurrentQuote();
  if (areUnsortedArraysEqual(config.quoteLength, [-2])) {
    return { id: getSelectedQuoteId() };
  }
  return null;
}

/** mode2 to share, null when unknown (quotes during the daily) */
export function getShareMode2(config: ConfigType): Mode2<Mode> | null {
  const quote = getShareQuote(config);
  if (config.mode === "quote" && quote === null && isDailyActive()) {
    return null;
  }
  return getMode2(config, quote);
}

export function ShareTestSettings(): JSXElement {
  const config = createShareConfig();
  const form = createForm(() => ({
    defaultValues: {
      mode: false,
      mode2: false,
      customText: false,
      punctuation: false,
      numbers: false,
      language: false,
      difficulty: false,
      funbox: false,
    },
  }));

  const formValues = form.useStore((s) => s.values);

  const url = () => {
    const baseUrl = `${location.origin}?testSettings=`;
    const settings: SharedTestSettings = new Array(8).fill(
      null,
    ) as SharedTestSettings;
    const values = formValues();

    const settingsMap = [
      { enabled: values.mode, getValue: () => config().mode },
      {
        enabled: values.mode2,
        getValue: () => getShareMode2(config()),
      },
      { enabled: values.customText, getValue: () => CustomText.getData() },
      { enabled: values.punctuation, getValue: () => config().punctuation },
      { enabled: values.numbers, getValue: () => config().numbers },
      { enabled: values.language, getValue: () => config().language },
      { enabled: values.difficulty, getValue: () => config().difficulty },
      { enabled: values.funbox, getValue: () => config().funbox },
    ];

    for (const [index, { enabled, getValue }] of settingsMap.entries()) {
      if (enabled) {
        settings[index] = getValue();
      }
    }

    const compressed = compressToURI(JSON.stringify(settings));
    return baseUrl + compressed;
  };

  const mode2subtext = () => {
    let out = "";
    if (config().mode === "quote") {
      out += "Quote ID ";
    }
    out += capitalizeFirstLetter(getShareMode2(config()) ?? "none");

    if (config().mode === "time") {
      out += " seconds";
    }
    if (config().mode === "words") {
      out += " words";
    }

    return out;
  };

  return (
    <AnimatedModal id="ShareTestSettings" title="Share test settings">
      <form.Field name="mode">
        {(field) => (
          <Checkbox
            field={() => field()}
            class="items-start"
            label={
              <div>
                <div>Mode</div>
                <div class="text-em-xs text-sub">
                  {capitalizeFirstLetter(config().mode)}
                </div>
              </div>
            }
          />
        )}
      </form.Field>

      <Show when={config().mode === "custom"}>
        <form.Field name="customText">
          {(field) => (
            <Checkbox
              field={() => field()}
              class={cn(
                "ml-8 items-start",
                formValues().mode ? "" : "pointer-events-none opacity-33",
              )}
              label={
                <div>
                  <div>Custom text</div>
                  <div class="text-em-xs text-sub">
                    {CustomText.getData().text.length}{" "}
                    {CustomText.getData().pipeDelimiter ? "sections" : "words"},{" "}
                    {CustomText.getData().mode} mode,{" "}
                    {CustomText.getData().limit.value}{" "}
                    {CustomText.getData().limit.mode} limit
                  </div>
                </div>
              }
            />
          )}
        </form.Field>
      </Show>
      <Show
        when={
          config().mode !== "custom" &&
          config().mode !== "zen" &&
          getShareMode2(config()) !== null
        }
      >
        <form.Field name="mode2">
          {(field) => (
            <Checkbox
              field={() => field()}
              class={cn(
                "ml-8 items-start",
                formValues().mode ? "" : "pointer-events-none opacity-33",
              )}
              label={
                <div>
                  <div>Mode2</div>
                  <div class="text-em-xs text-sub">{mode2subtext()}</div>
                </div>
              }
            />
          )}
        </form.Field>
      </Show>

      <Show when={config().mode !== "zen"}>
        <form.Field name="punctuation">
          {(field) => (
            <Checkbox
              field={() => field()}
              class="items-start"
              label={
                <div>
                  <div>Punctuation</div>
                  <div class="text-em-xs text-sub">
                    {config().punctuation ? "enabled" : "disabled"}
                  </div>
                </div>
              }
            />
          )}
        </form.Field>
        <form.Field name="numbers">
          {(field) => (
            <Checkbox
              field={() => field()}
              class="items-start"
              label={
                <div>
                  <div>Numbers</div>
                  <div class="text-em-xs text-sub">
                    {config().numbers ? "enabled" : "disabled"}
                  </div>
                </div>
              }
            />
          )}
        </form.Field>
        <form.Field name="language">
          {(field) => (
            <Checkbox
              field={() => field()}
              class="items-start"
              label={
                <div>
                  <div>Language</div>
                  <div class="text-em-xs text-sub">{config().language}</div>
                </div>
              }
            />
          )}
        </form.Field>
        <form.Field name="difficulty">
          {(field) => (
            <Checkbox
              field={() => field()}
              class="items-start"
              label={
                <div>
                  <div>Difficulty</div>
                  <div class="text-em-xs text-sub">{config().difficulty}</div>
                </div>
              }
            />
          )}
        </form.Field>
      </Show>
      <form.Field name="funbox">
        {(field) => (
          <Checkbox
            field={() => field()}
            class="items-start"
            label={
              <div>
                <div>Funbox</div>
                <div class="text-em-xs text-sub">
                  {config().funbox.length > 0
                    ? config().funbox.join(", ")
                    : `none`}
                </div>
              </div>
            }
          />
        )}
      </form.Field>
      <textarea
        placeholder="url"
        value={url()}
        readOnly
        onClick={(e) => e.currentTarget.select()}
      ></textarea>
      <Button
        variant="button"
        text="copy to clipboard"
        fa={{
          icon: "fa-copy",
        }}
        onClick={() => {
          void navigator.clipboard
            .writeText(url())
            .then(() => {
              showSuccessNotification("URL copied to clipboard");
            })
            .catch((error: unknown) => {
              showSuccessNotification("Failed to copy URL", { error });
            });
        }}
      />
      <Show when={url().length > 2000}>
        <div class="flex place-items-center gap-2 text-xs text-error">
          <Fa icon="fa-exclamation-triangle" />
          <span>The URL is over 2000 characters long - it might not work</span>
        </div>
      </Show>
    </AnimatedModal>
  );
}
