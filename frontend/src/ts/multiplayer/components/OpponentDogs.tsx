import {
  createEffect,
  createMemo,
  createResource,
  For,
  JSXElement,
  on,
  onCleanup,
  Show,
} from "solid-js";
import { createStore } from "solid-js/store";

import type { PlayerProgress, PlayerState } from "../protocol";

import { renderAccessorySvg } from "../../accessories/art";
import {
  loadCharacterSvg,
  type Character,
} from "../../components/pages/test/character-frames";
import { cn } from "../../utils/cn";
import { prefersReducedMotion } from "../../utils/misc";
import {
  isCompactRace,
  nearestDogsNote,
  nearestOpponents,
} from "../nearest-players";
import {
  advanced,
  nextPaw,
  opponentFrame,
  pawIntervalMs,
  steppedShakeDuration,
  TYPING_HOLD_MS,
  type OpponentFrame,
  type OpponentPaw,
} from "../opponent-dog";
import { createPlayerIds, createSeat } from "../seats";
import { myId, opponentProgress, playerAccessory, room } from "../store";
import { PlayerName } from "./PlayerName";
import { ordinal, playerText } from "./ui";

const FRAMES: readonly OpponentFrame[] = [
  "idle",
  "left",
  "right",
  "winnerSmall",
];
/** at this many opponents the name tags go (the progress bars carry names) */
const DENSE_AT = 5;
const MAX_OPPONENTS = 7;

async function loadFrames(
  character: Character,
): Promise<Partial<Record<OpponentFrame, string>>> {
  const entries = await Promise.all(
    FRAMES.map(async (f) => [f, await loadCharacterSvg(character, f)] as const),
  );
  return Object.fromEntries(entries);
}

function OpponentDog(props: {
  player: PlayerState;
  progress: PlayerProgress | undefined;
  frame: OpponentFrame;
  place: number;
  dense: boolean;
}): JSXElement {
  const [frames] = createResource(() => props.player.character, loadFrames);
  const wpm = () => Math.round(props.progress?.wpm ?? 0);
  const finished = () => props.progress?.finished ?? props.player.finished;
  // paw frames share one placement, so a paw press doesn't rebuild the overlay
  const accessorySvg = createMemo(() =>
    renderAccessorySvg(
      props.player.character,
      playerAccessory(props.player),
      props.frame === "winnerSmall" ? "winnerSmall" : "idle",
    ),
  );

  return (
    <div
      class={cn("grid w-20 justify-items-center gap-1 min-[1200px]:w-28", {
        "opacity-40": !props.player.connected,
      })}
      data-testid="mp-opponent-dog"
      data-player-id={props.player.id}
      data-character={props.player.character}
      data-frame={props.frame}
    >
      <div class="relative size-14 min-[1200px]:size-18">
        <div
          class="animate-shake absolute inset-0"
          style={{
            "animation-duration": `${prefersReducedMotion() ? 0 : steppedShakeDuration(wpm())}s`,
          }}
        >
          <div class="dog-color absolute inset-0 text-(--pug-ink)">
            <For each={FRAMES}>
              {(name) => (
                // hidden frames skip rendering but keep their layout
                // (content-visibility), so a paw press is cheap; a display
                // toggle rebuilt a whole svg's layout per press, for every dog
                <div
                  class={cn("absolute inset-0 [&>svg]:h-full [&>svg]:w-full", {
                    "[content-visibility:hidden]": props.frame !== name,
                  })}
                  // oxlint-disable-next-line solid/no-innerhtml -- same-origin static svg, sanitised by normalizePugSvg
                  innerHTML={frames.latest?.[name] ?? ""}
                ></div>
              )}
            </For>
          </div>
          <Show when={accessorySvg() !== ""}>
            <div
              class="pointer-events-none absolute inset-0 [&>svg]:h-full [&>svg]:w-full"
              data-testid="mp-opponent-accessory"
              // oxlint-disable-next-line solid/no-innerhtml -- svg built from constants in accessories/art.ts
              innerHTML={accessorySvg()}
            ></div>
          </Show>
        </div>
        <Show when={props.dense}>
          <span
            class={cn(
              "absolute -top-1 -left-1 grid size-5 place-items-center rounded-full bg-sub-alt text-xs leading-none font-(--font) font-bold",
              playerText(props.player.color),
            )}
          >
            {props.player.color.slice(3)}
          </span>
        </Show>
      </div>
      <Show when={!props.dense}>
        <span
          class={cn(
            "w-full min-w-0 text-center text-xs leading-tight font-(--font)",
            playerText(props.player.color),
          )}
        >
          <PlayerName player={props.player} truncate />
        </span>
      </Show>
      <span class="text-xs leading-none font-(--font) whitespace-nowrap text-sub">
        <Show
          when={props.player.connected}
          fallback={<span>reconnecting</span>}
        >
          {finished() ? ordinal(props.place) : `${wpm()} wpm`}
        </Show>
      </span>
    </div>
  );
}

/** rank by finish, then position (word, then char) */
function places(
  players: PlayerState[],
  progress: Map<string, PlayerProgress>,
): Map<string, number> {
  const key = (p: PlayerState) => {
    const pr = progress.get(p.id);
    return [
      pr?.finished === true || p.finished ? 1 : 0,
      pr?.wordIndex ?? 0,
      pr?.charIndex ?? 0,
    ];
  };
  const sorted = [...players].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    for (let i = 0; i < ka.length; i++) {
      const d = (kb[i] ?? 0) - (ka[i] ?? 0);
      if (d !== 0) return d;
    }
    return 0;
  });
  return new Map(
    sorted.map((p, i) => {
      const rank = i + 1;
      return [p.id, p.place ?? rank];
    }),
  );
}

/**
 * Opponents' dogs above the progress bars, driven by race:progress: paws
 * alternate while their position moves (rate from wpm), idle when still,
 * winner-small when finished, dimmed while reconnecting. Decorative and
 * aria-hidden: the progress bars already announce each name and place, so
 * screen readers hear every opponent once. Hidden on phones (heads sit in the bars).
 */
export function OpponentDogs(): JSXElement {
  const progressById = createMemo(
    () => new Map(opponentProgress().map((p) => [p.id, p])),
  );
  const compact = () => isCompactRace(room()?.players.length ?? 0);
  /** over 8 players: the ones nearest you (progress read only then) */
  const opponents = createMemo(() => {
    const players = room()?.players ?? [];
    return (
      compact()
        ? nearestOpponents(players, myId(), progressById())
        : players.filter((p) => p.id !== myId())
    ).slice(0, MAX_OPPONENTS);
  });
  // rows keyed by id: room:state (one lands as the race starts) replaces
  // every player object, and rebuilding a dog re-parses its svg frames
  const opponentIds = createPlayerIds(() => opponents());
  const placeById = createMemo(() =>
    places(room()?.players ?? [], progressById()),
  );
  const reduced = prefersReducedMotion();

  // paw state lives outside solid; only the shown paw is reactive
  const [paws, setPaws] = createStore<Record<string, OpponentPaw>>({});
  const anim = new Map<
    string,
    { last?: PlayerProgress; typingUntil: number; nextAt: number }
  >();
  let raf: number | undefined;

  const step = (now: number): void => {
    raf = undefined;
    let busy = false;
    for (const p of opponents()) {
      const st = anim.get(p.id);
      const typing = st !== undefined && now < st.typingUntil;
      let paw = paws[p.id] ?? "idle";
      if (!typing) {
        paw = "idle";
      } else if (now >= st.nextAt) {
        paw = nextPaw(paw);
        st.nextAt = now + pawIntervalMs(progressById().get(p.id)?.wpm ?? 0);
      }
      if (paws[p.id] !== paw) setPaws(p.id, paw);
      busy ||= typing;
    }
    if (busy) raf = requestAnimationFrame(step);
  };

  createEffect(
    on(opponentProgress, (list) => {
      if (reduced) return;
      const now = performance.now();
      for (const p of list) {
        const st = anim.get(p.id) ?? { typingUntil: 0, nextAt: 0 };
        if (!p.finished && advanced(st.last, p)) {
          // starting to type: first paw after a random part of an interval,
          // so several dogs don't paddle in lockstep
          if (now >= st.typingUntil) {
            st.nextAt = now + Math.random() * pawIntervalMs(p.wpm);
          }
          st.typingUntil = now + TYPING_HOLD_MS;
        }
        st.last = p;
        anim.set(p.id, st);
      }
      raf ??= requestAnimationFrame(step);
    }),
  );
  onCleanup(() => {
    if (raf !== undefined) cancelAnimationFrame(raf);
  });

  const frameOf = (p: PlayerState): OpponentFrame =>
    opponentFrame({
      finished: progressById().get(p.id)?.finished ?? p.finished,
      connected: p.connected,
      typing: (paws[p.id] ?? "idle") !== "idle",
      paw: paws[p.id] ?? "idle",
      reducedMotion: reduced,
    });

  return (
    <Show when={opponents().length > 0}>
      <div
        class="flex flex-wrap justify-center gap-x-4 gap-y-2 max-[601px]:hidden"
        aria-hidden="true"
        data-testid="mp-opponent-dogs"
      >
        <For each={opponentIds()}>
          {(id) => {
            const seat = createSeat(id, opponents);
            return (
              <Show when={seat()}>
                {(p) => (
                  <div class="contents">
                    <OpponentDog
                      player={p()}
                      progress={progressById().get(id)}
                      frame={frameOf(p())}
                      place={placeById().get(id) ?? 1}
                      dense={opponentIds().length >= DENSE_AT}
                    />
                  </div>
                )}
              </Show>
            );
          }}
        </For>
        <Show when={compact()}>
          <span
            class="basis-full text-center text-xs text-sub"
            data-testid="mp-opponent-dogs-note"
          >
            {nearestDogsNote(
              opponentIds().length,
              (room()?.players ?? []).filter((p) => p.id !== myId()).length,
            )}
          </span>
        </Show>
      </div>
    </Show>
  );
}
