import { format as formatDate } from "date-fns/format";
import { createMemo, createSignal, For, JSXElement, Show } from "solid-js";

import { getTheme } from "../../../states/theme";
import { statsCopy } from "../../../stats/copy";
import {
  filterResults,
  formatStat,
  ModeFilter,
  modeLabel,
  RangeFilter,
  rollingAverage,
  tooltipLabel,
  trendSummary,
} from "../../../stats/derive";
import { StatsResult } from "../../../stats/store";
import { Button } from "../../common/Button";
import { ChartJs } from "../../common/ChartJs";
import { H2 } from "../../common/Headers";
import { FilterGroup } from "./FilterGroup";

const MODES: ModeFilter[] = ["all", "time", "words", "quote", "custom"];
const RANGES: RangeFilter[] = [25, 100, "all"];

/** speed or accuracy per test with a rolling average, filters and a table */
export function StatsChart(props: {
  kind: "speed" | "accuracy";
  results: StatsResult[];
  pick: (r: StatsResult) => number;
}): JSXElement {
  const copy = (): (typeof statsCopy)["speed" | "accuracy"] =>
    statsCopy[props.kind];
  const [mode, setMode] = createSignal<ModeFilter>("all");
  const [range, setRange] = createSignal<RangeFilter>(100);
  const [asTable, setAsTable] = createSignal(false);

  const shown = createMemo(() => filterResults(props.results, mode(), range()));
  const values = createMemo(() => shown().map((r) => props.pick(r)));
  const rolling = createMemo(() => rollingAverage(values()));
  const fmt = (n: number): string => formatStat(n, props.kind);

  const summary = (): string | null =>
    trendSummary(values(), props.kind === "speed" ? "wpm" : "%");

  const ariaLabel = (): string => {
    const v = values();
    if (v.length === 0) return statsCopy.noFiltered;
    const last = v.at(-1) ?? 0;
    const best = Math.max(...v);
    const avg = rolling().at(-1) ?? 0;
    return `${copy().title} chart, ${v.length} tests. latest ${fmt(last)}, best ${fmt(best)}, ${copy().rolling} ${fmt(avg)}.${summary() !== null ? ` ${summary()}` : ""}`;
  };

  const headingId = (): string => `stats-${props.kind}-title`;

  return (
    <section
      class="grid gap-3"
      aria-labelledby={headingId()}
      data-testid={`stats-${props.kind}`}
    >
      <H2
        id={headingId()}
        text={copy().title}
        fa={{ icon: props.kind === "speed" ? "fa-chart-line" : "fa-bullseye" }}
        class="pb-0 text-[1.5em] text-text"
      />
      <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
        <FilterGroup
          label={statsCopy.filters.mode}
          options={MODES.map((m) => ({
            value: m,
            text: statsCopy.filters.modes[m],
          }))}
          value={mode()}
          onChange={setMode}
        />
        <FilterGroup
          label={statsCopy.filters.range}
          options={RANGES.map((r) => ({
            value: r,
            text: statsCopy.filters.ranges[r],
          }))}
          value={range()}
          onChange={setRange}
        />
        <Button
          variant="text"
          class="min-h-11"
          text={asTable() ? statsCopy.showChart : statsCopy.showTable}
          fa={{ icon: asTable() ? "fa-chart-line" : "fa-table" }}
          onClick={() => setAsTable((v) => !v)}
          dataset={{ "data-testid": `stats-${props.kind}-toggle` }}
        />
      </div>
      <Show when={summary()}>{(text) => <p class="text-sub">{text()}</p>}</Show>
      <Show
        when={values().length > 0}
        fallback={<p class="text-sub">{statsCopy.noFiltered}</p>}
      >
        <Show
          when={asTable()}
          fallback={
            <div
              role="img"
              aria-label={ariaLabel()}
              class="relative h-64 w-full"
              data-testid={`stats-${props.kind}-chart`}
            >
              <ChartJs
                name={`stats-${props.kind}`}
                type="line"
                data={{
                  labels: shown().map((_, i) => i + 1),
                  datasets: [
                    {
                      label: copy().unit,
                      data: values(),
                      borderColor: getTheme().sub,
                      backgroundColor: getTheme().sub,
                      pointRadius: 2,
                      borderWidth: 0,
                      showLine: false,
                      fill: false,
                    },
                    {
                      label: copy().rolling,
                      data: rolling(),
                      borderColor: getTheme().main,
                      pointRadius: 0,
                      borderWidth: 2,
                      tension: 0.3,
                      fill: false,
                    },
                  ],
                }}
                options={{
                  responsive: true,
                  maintainAspectRatio: false,
                  animation: false,
                  plugins: {
                    tooltip: {
                      enabled: true,
                      // same whole numbers as the table and the summary
                      callbacks: {
                        label: (item) =>
                          tooltipLabel(
                            item.dataset.label,
                            item.parsed.y,
                            props.kind,
                          ),
                      },
                    },
                  },
                  scales: {
                    x: { ticks: { maxTicksLimit: 8 } },
                    y: {
                      beginAtZero: props.kind === "speed",
                      ...(props.kind === "accuracy" ? { max: 100 } : {}),
                    },
                  },
                }}
              />
            </div>
          }
        >
          <div
            class="max-h-96 overflow-auto rounded-lg bg-sub-alt"
            tabIndex={0}
            role="region"
            aria-label={`${copy().title} table`}
          >
            <table
              class="w-full text-left"
              data-testid={`stats-${props.kind}-table`}
            >
              <caption class="p-2 text-left text-sub">
                {`${copy().title} per test, oldest first`}
              </caption>
              <thead>
                <tr class="text-sub">
                  <th scope="col" class="p-2">
                    #
                  </th>
                  <th scope="col" class="p-2">
                    when
                  </th>
                  <th scope="col" class="p-2">
                    mode
                  </th>
                  <th scope="col" class="p-2">
                    {copy().unit}
                  </th>
                  <th scope="col" class="p-2">
                    {copy().rolling}
                  </th>
                </tr>
              </thead>
              <tbody>
                <For each={shown()}>
                  {(r, i) => (
                    <tr>
                      <th scope="row" class="p-2 font-normal text-sub">
                        {i() + 1}
                      </th>
                      <td class="p-2 whitespace-nowrap">
                        {formatDate(r.t, "d MMM HH:mm")}
                      </td>
                      <td class="p-2 whitespace-nowrap">{modeLabel(r)}</td>
                      <td class="p-2">{fmt(values()[i()] ?? 0)}</td>
                      <td class="p-2">{fmt(rolling()[i()] ?? 0)}</td>
                    </tr>
                  )}
                </For>
              </tbody>
            </table>
          </div>
        </Show>
      </Show>
    </section>
  );
}
