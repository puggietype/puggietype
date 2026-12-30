import { format as formatDate } from "date-fns/format";
import { For, JSXElement } from "solid-js";

import { statsCopy } from "../../../stats/copy";
import { modeLabel, RECENT_COUNT } from "../../../stats/derive";
import { StatsResult } from "../../../stats/store";
import { H2 } from "../../common/Headers";

export function StatsRecent(props: { results: StatsResult[] }): JSXElement {
  const copy = statsCopy.recent;
  const recent = (): StatsResult[] =>
    props.results.slice(-RECENT_COUNT).reverse();
  return (
    <section
      class="grid gap-3"
      aria-labelledby="stats-recent-title"
      data-testid="stats-recent"
    >
      <H2
        id="stats-recent-title"
        text={copy.title}
        fa={{ icon: "fa-history" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <div
        class="overflow-x-auto rounded-lg bg-sub-alt"
        tabIndex={0}
        role="region"
        aria-label={`${copy.title} table`}
      >
        <table class="w-full text-left">
          <caption class="sr-only">{copy.caption}</caption>
          <thead>
            <tr class="text-sub">
              <For each={copy.cols}>
                {(col) => (
                  <th scope="col" class="p-2 font-normal whitespace-nowrap">
                    {col}
                  </th>
                )}
              </For>
            </tr>
          </thead>
          <tbody>
            <For each={recent()}>
              {(r) => (
                <tr data-testid="stats-recent-row">
                  <th scope="row" class="p-2 font-normal whitespace-nowrap">
                    {formatDate(r.t, "d MMM HH:mm")}
                  </th>
                  <td class="p-2 whitespace-nowrap">{modeLabel(r)}</td>
                  <td class="p-2 text-main">{Math.round(r.wpm)}</td>
                  <td class="p-2">{Math.round(r.raw)}</td>
                  <td class="p-2">{Math.round(r.acc)}%</td>
                  <td class="p-2">
                    {r.con === null ? "-" : `${Math.round(r.con)}%`}
                  </td>
                </tr>
              )}
            </For>
          </tbody>
        </table>
      </div>
    </section>
  );
}
