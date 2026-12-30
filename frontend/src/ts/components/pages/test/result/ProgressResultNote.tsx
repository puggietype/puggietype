import { For, JSXElement, Show } from "solid-js";

import { badgeById } from "../../../../progress/badges";
import { progressCopy } from "../../../../progress/copy";
import { ProgressGain } from "../../../../progress/progress";
import { Fa } from "../../../common/Fa";

/**
 * a small pill under the main stats when this test reached a level or badge.
 * The "badges earned:" label and each badge name don't break inside, and the
 * "·" stays with the level, so lines only break between names at 320px.
 */
export function ProgressResultNote(props: { gain: ProgressGain }): JSXElement {
  const names = (): string[] =>
    props.gain.badges
      .map((id) => badgeById(id)?.name)
      .filter((n): n is string => n !== undefined);
  return (
    <p
      class="mb-4 flex w-fit max-w-full items-start gap-2 rounded-lg bg-sub-alt px-3 py-1.5 text-sm text-text"
      role="status"
      data-testid="progress-result-note"
    >
      <span aria-hidden="true" class="shrink-0">
        <Fa icon="fa-award" />
      </span>
      <span class="min-w-0">
        <Show when={props.gain.level}>
          {(level) => (
            <span class="whitespace-nowrap">
              {progressCopy.levelReached(level())}
            </span>
          )}
        </Show>
        <Show when={props.gain.level !== undefined && names().length > 0}>
          {"\u00a0· "}
        </Show>
        <Show when={names().length > 0}>
          <span class="whitespace-nowrap">
            {progressCopy.badgeEarnedLabel(names().length)}
          </span>{" "}
          <For each={names()}>
            {(name, i) => (
              <>
                <span class="whitespace-nowrap">
                  {name}
                  {i() < names().length - 1 ? "," : ""}
                </span>
                {i() < names().length - 1 ? " " : ""}
              </>
            )}
          </For>
        </Show>
      </span>
    </p>
  );
}
