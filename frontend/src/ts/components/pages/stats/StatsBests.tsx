import { format as formatDate } from "date-fns/format";
import { For, JSXElement, Show } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { PbCard, pbCards } from "../../../stats/derive";
import { StatsStore } from "../../../stats/store";
import { H2 } from "../../common/Headers";
import { StartTestButton } from "./StartTestButton";

function cardLabel(card: PbCard): string {
  return card.mode2 === null ? card.mode : `${card.mode} ${card.mode2}`;
}

function tags(best: NonNullable<PbCard["best"]>): string[] {
  const out: string[] = [];
  if (best.punc) out.push(statsCopy.bests.punctuation);
  if (best.num) out.push(statsCopy.bests.numbers);
  if (best.lang !== "english") out.push(best.lang.replace(/_/g, " "));
  return out;
}

/** best per common mode, any language, punctuation or numbers */
export function StatsBests(props: { pbs: StatsStore["pbs"] }): JSXElement {
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-bests-title"
      data-testid="stats-bests"
    >
      <H2
        id="stats-bests-title"
        text={statsCopy.bests.title}
        fa={{ icon: "fa-crown" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <ul class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4">
        <For each={pbCards(props.pbs)}>
          {(card) => (
            <li class="grid content-start gap-1 rounded-lg bg-sub-alt p-3">
              <h3 class="text-sm text-sub">{cardLabel(card)}</h3>
              <Show
                when={card.best}
                fallback={
                  <>
                    <p class="text-sub">{statsCopy.bests.noTest}</p>
                    <StartTestButton
                      variant="text"
                      text={statsCopy.bests.start(cardLabel(card))}
                      slot={card}
                    />
                  </>
                }
              >
                {(best) => (
                  <>
                    <p class="text-2xl text-main">
                      {Math.round(best().wpm)}
                      <span class="text-sm text-sub"> wpm</span>
                    </p>
                    <p class="text-sm">{Math.round(best().acc)}% acc</p>
                    <p class="text-sm text-sub">
                      {formatDate(best().t, "d MMM yyyy")}
                    </p>
                    <Show when={tags(best()).length > 0}>
                      <p class="flex flex-wrap gap-1">
                        <For each={tags(best())}>
                          {(tag) => (
                            <span class="rounded bg-bg px-1.5 text-xs text-sub">
                              {tag}
                            </span>
                          )}
                        </For>
                      </p>
                    </Show>
                  </>
                )}
              </Show>
            </li>
          )}
        </For>
      </ul>
    </section>
  );
}
