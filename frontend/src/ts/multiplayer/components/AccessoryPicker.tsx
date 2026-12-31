import { createUniqueId, For, JSXElement, Show } from "solid-js";

import { renderAccessoryIconSvg } from "../../accessories/art";
import {
  getActiveAccessories,
  type AccessoryId,
} from "../../accessories/seasons";
import { Fa } from "../../components/common/Fa";
import { getTheme } from "../../states/theme";
import { cn } from "../../utils/cn";
import { gridMove } from "../helpers";
import { dogPickColor } from "../theme-contrast";

/** 3 wide at every width: none + 5 items = 3×2, ~80px tiles on a 320px phone */
export const ACCESSORY_COLS = 3;

type Option = { id: AccessoryId; label: string };

/**
 * seasonal accessory radio grid (lobby card + settings). Arrow keys move and
 * pick like CharacterPicker; `compact` drops the heading (settings has its own)
 */
export function AccessoryPicker(props: {
  selected: AccessoryId;
  onSelect: (id: AccessoryId) => void;
  locked?: boolean;
  compact?: boolean;
  seasonName?: string;
}): JSXElement {
  const labelId = createUniqueId();
  const radios: HTMLButtonElement[] = [];
  const options = (): Option[] => [
    { id: "none", label: "none" },
    ...getActiveAccessories().map((a) => ({ id: a.id, label: a.label })),
  ];
  const title = (): string =>
    `${(props.seasonName ?? "seasonal").toLowerCase()} accessory`;
  const selectedLabel = (): string =>
    options().find((o) => o.id === props.selected)?.label ?? "none";

  const pick = (id: AccessoryId): void => {
    if (props.locked !== true && id !== props.selected) props.onSelect(id);
  };

  const onKeyDown = (e: KeyboardEvent, index: number): void => {
    const list = options();
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      pick(list[index]?.id ?? props.selected);
      return;
    }
    const next = gridMove(index, e.key, ACCESSORY_COLS, list.length);
    if (next === undefined) return;
    e.preventDefault();
    radios[next]?.focus();
    pick(list[next]?.id ?? props.selected);
  };

  return (
    <div
      class="grid min-w-0 content-start gap-3 max-xxs:gap-2"
      data-testid="accessory-picker-root"
      // same ring/check colour as the dog picker on every theme
      style={{ "--dog-pick": dogPickColor(getTheme()).css }}
    >
      <div
        class={cn(
          "flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1",
          props.compact === true && "sr-only",
        )}
      >
        <div class="text-sm tracking-wide text-sub" id={labelId}>
          {title()}
        </div>
        <Show when={props.compact !== true}>
          <div class="text-sm text-sub" aria-live="polite">
            <Show
              when={props.locked === true}
              fallback={
                <>
                  wearing <span class="text-main">{selectedLabel()}</span>
                </>
              }
            >
              un-ready to change accessory
            </Show>
          </div>
        </Show>
      </div>
      <div
        role="radiogroup"
        aria-labelledby={labelId}
        aria-disabled={props.locked === true ? "true" : undefined}
        class="grid w-full max-w-md min-w-0 grid-cols-3 gap-2 justify-self-center"
        data-testid="accessory-picker"
        title={
          props.locked === true ? "un-ready to change accessory" : undefined
        }
      >
        <For each={options()}>
          {(o, i) => (
            <button
              ref={(el) => (radios[i()] = el)}
              type="button"
              role="radio"
              aria-checked={o.id === props.selected}
              aria-disabled={props.locked === true ? "true" : undefined}
              tabIndex={o.id === props.selected ? 0 : -1}
              class={cn(
                "relative grid min-w-0 justify-items-center gap-1 rounded-lg border-2 bg-bg px-1 py-2 text-center text-xs leading-tight text-text transition-[border-color,opacity]",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-main",
                // selected: ring + check + label colour, not colour alone
                o.id === props.selected
                  ? "border-(--dog-pick)"
                  : "border-transparent hover:border-sub",
                props.locked === true && "cursor-not-allowed",
                props.locked === true &&
                  o.id !== props.selected &&
                  "opacity-40 hover:border-transparent",
              )}
              data-testid={`accessory-option-${o.id}`}
              data-selected={String(o.id === props.selected)}
              onClick={() => pick(o.id)}
              onKeyDown={(e) => onKeyDown(e, i())}
            >
              <span
                class={cn(
                  "grid place-items-center",
                  props.compact === true ? "size-9" : "size-11",
                )}
                aria-hidden="true"
              >
                <Show
                  when={o.id !== "none" && o.id}
                  fallback={<Fa icon="fa-ban" class="text-2xl text-sub" />}
                >
                  {(id) => (
                    <span
                      class="size-full [&>svg]:size-full"
                      // oxlint-disable-next-line solid/no-innerhtml -- svg built from constants in accessories/art.ts
                      innerHTML={renderAccessoryIconSvg(id())}
                    ></span>
                  )}
                </Show>
              </span>
              <span class="w-full break-words">{o.label}</span>
              <Show when={o.id === props.selected}>
                {/* decorative: aria-checked carries the state */}
                <span
                  class="absolute -top-2 -right-2 grid size-5 place-items-center rounded-full bg-(--dog-pick) text-xs text-bg"
                  aria-hidden="true"
                  data-testid="accessory-check"
                >
                  <Fa icon="fa-check" />
                </span>
              </Show>
            </button>
          )}
        </For>
      </div>
    </div>
  );
}
