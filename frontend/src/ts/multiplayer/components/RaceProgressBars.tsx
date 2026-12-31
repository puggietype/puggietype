import { createMemo, For, JSXElement, Show } from "solid-js";

import type { PlayerState } from "../protocol";

import { Fa } from "../../components/common/Fa";
import { getTheme } from "../../states/theme";
import { cn } from "../../utils/cn";
import { progressFillTransform } from "../caret-position";
import { isFlagEnabled } from "../feature-flags";
import { compactRows, compactSummary, isCompactRace } from "../nearest-players";
import { createPlayerIds, createSeat } from "../seats";
import { selfPillText } from "../self-highlight";
import {
  myId,
  opponentProgress,
  playerAccessory,
  race,
  room,
  showOpponentCarets,
} from "../store";
import { CharacterImage } from "./CharacterImage";
import { PlayerName } from "./PlayerName";
import { playerBg, playerText } from "./ui";

/** extra words of headroom in time mode, where the end isn't known */
const TIME_MODE_HEADROOM = 10;

/**
 * compact per-player progress bars, fed by race:progress. Always shown during
 * a race (focus mode and "carets off" included): the rows carry the names and
 * bot labels that the colour-only carets don't.
 */
export function RaceProgressBars(props: { class?: string }): JSXElement {
  const players = (): PlayerState[] => room()?.players ?? [];
  const progressById = createMemo(
    () => new Map(opponentProgress().map((p) => [p.id, p])),
  );
  /** over 8 players: you + your nearest 7, by live rank (same height as 8) */
  const compact = createMemo(() =>
    isCompactRace(players().length)
      ? compactRows(players(), myId(), progressById())
      : undefined,
  );
  const shown = (): PlayerState[] =>
    compact()?.rows.map((r) => r.player) ?? players();
  const rankOf = (id: string): number | undefined =>
    compact()?.rows.find((r) => r.player.id === id)?.rank;
  /** compact view, your row: a "you" pill replaces the rank (the caption has
   * it), swatch and "(you)" so the name keeps its room */
  const compactSelf = (id: string): boolean =>
    compact() !== undefined && id === myId();
  // phones, compact view only: shorter rows so the typing area stays on screen
  const tight = (cls: string): string | false => compact() !== undefined && cls;
  // rows keyed by id, so a room:state (one lands as the race starts) doesn't
  // rebuild every row
  const playerIds = createPlayerIds(shown);

  /** words done, fractional for the current word */
  const position = (id: string): number => {
    const p = progressById().get(id);
    const words = race()?.words ?? [];
    if (p === undefined) return 0;
    const word = words[p.wordIndex] ?? "";
    const partial = word.length > 0 ? p.charIndex / word.length : 0;
    return p.wordIndex + Math.min(1, partial);
  };

  const total = createMemo(() => {
    const info = race();
    if (info === undefined) return 1;
    if (info.settings.mode === "words") return info.words.length;
    const leader = Math.max(
      0,
      ...(room()?.players ?? []).map((p) => position(p.id)),
    );
    return leader + TIME_MODE_HEADROOM;
  });

  const finished = (id: string): boolean =>
    progressById().get(id)?.finished ??
    room()?.players.find((p) => p.id === id)?.finished ??
    false;

  const fraction = (id: string): number =>
    finished(id) && race()?.settings.mode === "words"
      ? 1
      : Math.min(1, position(id) / Math.max(1, total()));

  return (
    <div
      class={cn(
        "grid rounded-lg bg-sub-alt",
        (room()?.players.length ?? 0) > 4
          ? "gap-x-8 gap-y-1.5 px-4 py-3 md:grid-cols-2"
          : "gap-2 px-5 py-4",
        tight("max-[601px]:gap-y-1 max-[601px]:px-3 max-[601px]:py-2"),
        props.class,
      )}
      data-testid="mp-progress"
    >
      <For each={playerIds()}>
        {(id) => {
          const seat = createSeat(id, shown);
          return (
            <Show when={seat()}>
              {(player) => (
                <div
                  class={cn(
                    "grid min-w-0 grid-cols-[minmax(7.5rem,16rem)_1fr_2.5rem] items-center gap-3 text-sm font-(--font) max-[601px]:grid-cols-[minmax(0,12rem)_1fr_2rem] max-[601px]:gap-2",
                    tight("max-[601px]:gap-1.5"),
                  )}
                  data-testid="mp-progress-row"
                  data-player-id={id}
                >
                  <span
                    class={cn(
                      "flex min-w-0 items-center gap-1.5",
                      tight("max-[601px]:gap-1"),
                      playerText(player().color),
                      { "opacity-50": !player().connected },
                    )}
                  >
                    {/* phones: the dog strip collapses to a head per row */}
                    <Show
                      when={
                        isFlagEnabled("opponentDogs") && showOpponentCarets()
                      }
                    >
                      <CharacterImage
                        character={player().character}
                        frame="head"
                        accessory={playerAccessory(player())}
                        class={cn(
                          "hidden h-7 w-8 shrink-0 max-[601px]:block",
                          tight("max-[601px]:h-5 max-[601px]:w-6"),
                        )}
                      />
                    </Show>
                    {/* the colour of this player's caret, so each caret traces to a named row */}
                    <span
                      class={cn(
                        "size-2.5 shrink-0 rounded-full",
                        playerBg(player().color),
                        compactSelf(id) && "hidden",
                      )}
                      aria-hidden="true"
                      data-testid="mp-progress-swatch"
                      data-player-id={id}
                      data-color={player().color}
                    ></span>
                    <span class="flex min-w-0 items-baseline leading-tight">
                      <Show when={compactSelf(id)}>
                        <span
                          class="mr-1.5 shrink-0 self-center rounded bg-main px-1 text-xs leading-4 font-bold"
                          style={{ color: selfPillText(getTheme()) }}
                          aria-hidden="true"
                          data-testid="mp-progress-you"
                        >
                          you
                        </span>
                      </Show>
                      <Show when={!compactSelf(id) && rankOf(id)}>
                        {(rank) => (
                          <span
                            class="shrink-0 pr-1.5 text-sub"
                            data-testid="mp-progress-rank"
                          >
                            #{rank()}
                          </span>
                        )}
                      </Show>
                      <PlayerName player={player()} truncate />
                      <Show when={id === myId()}>
                        <span
                          class={cn(
                            "shrink-0 whitespace-pre",
                            compactSelf(id) && "sr-only",
                          )}
                        >
                          {" "}
                          (you)
                        </span>
                      </Show>
                    </span>
                  </span>
                  <div class="h-1.5 overflow-hidden rounded-full bg-bg">
                    {/* a full-width rounded fill slid by translateX inside the
                        clipped track: no layout per frame (unlike width) and the
                        right end stays round (unlike scaleX) */}
                    <div
                      class={cn(
                        "h-full w-full rounded-full transition-transform duration-200 ease-linear will-change-transform",
                        playerBg(player().color),
                      )}
                      data-testid="mp-progress-fill"
                      style={{
                        transform: progressFillTransform(fraction(id)),
                      }}
                    ></div>
                  </div>
                  <span
                    class={cn("text-right", playerText(player().color))}
                    title={finished(id) ? "finished" : "wpm"}
                  >
                    <Show
                      when={finished(id)}
                      fallback={Math.round(progressById().get(id)?.wpm ?? 0)}
                    >
                      <Fa icon="fa-check" />
                    </Show>
                  </span>
                </div>
              )}
            </Show>
          );
        }}
      </For>
      <Show when={compact()}>
        {(c) => (
          <div
            class="truncate text-xs font-(--font) text-sub md:col-span-2"
            data-testid="mp-progress-summary"
          >
            {/* phones: the short form keeps it to one line */}
            <span class="max-[601px]:hidden">
              {compactSummary(c().myRank, c().total, c().rows.length)}
            </span>
            <span class="hidden max-[601px]:inline">
              {compactSummary(c().myRank, c().total, c().rows.length, true)}
            </span>
          </div>
        )}
      </Show>
    </div>
  );
}
