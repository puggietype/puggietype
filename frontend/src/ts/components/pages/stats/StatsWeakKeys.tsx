import { For, JSXElement, Show } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { charsTyped, weakKeys } from "../../../stats/derive";
import { KeyTotals } from "../../../stats/store";
import { H2 } from "../../common/Headers";

export function StatsWeakKeys(props: { keys: KeyTotals }): JSXElement {
  const copy = statsCopy.weakKeys;
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-weak-title"
      data-testid="stats-weak-keys"
    >
      <H2
        id="stats-weak-title"
        text={copy.title}
        fa={{ icon: "fa-keyboard" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <Show
        when={weakKeys(props.keys).length > 0}
        fallback={<p class="text-sub">{copy.none}</p>}
      >
        <ul class="flex flex-wrap gap-3">
          <For each={weakKeys(props.keys)}>
            {(key) => (
              <li class="grid min-w-16 justify-items-center gap-1 rounded-lg bg-sub-alt p-3">
                <kbd class="bg-transparent p-0 font-[inherit] text-2xl text-text">
                  {key.char}
                </kbd>
                <span class="text-sm text-text">
                  {copy.missed(Math.round(key.missRate * 100))}
                </span>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <p class="text-sm text-sub">{copy.basedOn(charsTyped(props.keys))}</p>
    </section>
  );
}
