import {
  createEffect,
  createSignal,
  For,
  JSXElement,
  onCleanup,
  Show,
} from "solid-js";

import { getActiveSeason } from "../../accessories/seasons";
import { Button } from "../../components/common/Button";
import { Fa } from "../../components/common/Fa";
import {
  characterName,
  DEFAULT_CHARACTER,
  prefetchCharacters,
} from "../../components/pages/test/character-frames";
import {
  showErrorNotification,
  showSuccessNotification,
} from "../../states/notifications";
import { cn } from "../../utils/cn";
import { botMixText, displayName, isBot } from "../bots";
import { isFlagEnabled } from "../feature-flags";
import { canStartRace, inviteLink, readyCount } from "../helpers";
import {
  MAX_PLAYERS,
  roomMaxPlayers,
  TIME_MODE2,
  WORDS_MODE2,
  type RoomState,
  type SettingsPatch,
} from "../protocol";
import {
  leaveRoom,
  rerollName,
  setAccessory,
  setReady,
  setRoomOpen,
  startRace,
  updateSettings,
} from "../race";
import {
  accessoriesOn,
  characterSelectOn,
  isHost,
  myAccessory,
  myCharacter,
  myId,
  openingRoom,
  openRoomsOn,
  playerAccessory,
} from "../store";
import { AccessoryPicker } from "./AccessoryPicker";
import { CharacterImage } from "./CharacterImage";
import { CharacterPicker } from "./CharacterPicker";
import { KickButton } from "./KickButton";
import { LobbyNickname, lobbyNicknameEditable } from "./LobbyNickname";
import { PlayerName } from "./PlayerName";
import { QuickChat } from "./QuickChat";
import { QuickChatBubble } from "./QuickChatBubble";
import { QuickChatMuteButton } from "./QuickChatMuteButton";
import { ReadyBadge } from "./ReadyBadge";
import { ReadyButton } from "./ReadyButton";
import { ReadyCount } from "./ReadyCount";
import { ReportButton } from "./ReportButton";
import { LANGUAGES, playerBg, settingsSummary, PRIMARY_BUTTON } from "./ui";

// below md the implicit grid column's min-content would push cards past a
// narrow viewport: pin it to the container and tighten the padding. Phones
// tighten vertically too (most below 331px), so the room code and the players
// card down to the player list sit above the pinned Ready bar on a 320×667
// screen
const CARD =
  "grid content-start gap-4 rounded-lg bg-sub-alt p-6 max-md:grid-cols-[minmax(0,1fr)] max-sm:gap-3 max-sm:px-4 max-sm:py-3 max-xxs:gap-2 max-xxs:py-2.5";
const LABEL = "text-sm tracking-wide text-sub";
/**
 * md+ (2 columns): room code, dogs and settings stack on the left; the players
 * card spans every row on the right and the last row (1fr) absorbs any extra
 * height, so the left cards keep their spacing. DOM order puts the players
 * card second: on phones it sits under the room code, so the nickname editor
 * and player list clear the pinned Ready bar; sm..md (1 column, Ready not
 * pinned) still shows it last
 */
const LEFT_CARD = "md:col-start-1 md:self-start";
/** md+ rows by optional left cards (dogs, accessory): literals for tailwind */
const LEFT_ROWS = [
  "md:grid-rows-[auto_1fr]",
  "md:grid-rows-[auto_auto_1fr]",
  "md:grid-rows-[auto_auto_auto_1fr]",
] as const;
const PLAYERS_CARD = "sm:max-md:order-last md:col-start-2 md:row-span-full";
const REROLL_COOLDOWN_MS = 2000;
/**
 * phones: the not-yet-ready button sits on the bottom edge (safe-area aware).
 * 1px + 0.5rem + 3rem button + 0.5rem: keep in sync with --ready-bar-h
 * (media-queries.scss), which lifts the scroll-to-top button and the page
 * bottom. Touch: the command line button (Overlays.tsx) sits in the bar, right
 * of Ready (1rem inset + 3rem + 0.75rem gap)
 */
const READY_PINNED =
  "max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:z-30 max-sm:border-t max-sm:border-sub-alt max-sm:bg-bg max-sm:px-4 max-sm:pt-2 max-sm:pb-[calc(0.5rem+env(safe-area-inset-bottom))] max-sm:pointer-coarse:pr-[4.75rem]";
/** compact while pinned, still a 48px tap target */
const READY_PINNED_BUTTON = "max-sm:h-12 max-sm:py-0";
/** on <html> while pinned: the ready-pinned: variant (tailwind.css) and #app */
const READY_PINNED_ATTR = "data-ready-pinned";

function OptionButton(props: {
  text: string;
  active: boolean;
  disabled: boolean;
  testId: string;
  onClick: () => void;
}): JSXElement {
  return (
    <Button
      variant="text"
      text={props.text}
      active={props.active}
      disabled={props.disabled}
      class={cn("px-3 py-1.5 font-(--font)", {
        "pointer-events-none opacity-100": props.disabled,
        "opacity-40": props.disabled && !props.active,
      })}
      dataset={{ "data-testid": props.testId }}
      onClick={props.onClick}
    />
  );
}

export function Lobby(props: { room: RoomState }): JSXElement {
  const me = () => props.room.players.find((p) => p.id === myId());
  const link = () => inviteLink(window.location.origin, props.room.code);
  /** a race or results is on without us: we sit it out here */
  const away = () => props.room.phase !== "lobby";
  const racing = () =>
    props.room.phase === "countdown" || props.room.phase === "racing";
  const readOnly = () => !isHost() || away();
  const showReady = () => !isHost();
  /** until we press it, a phone keeps the ready button in reach at the bottom */
  const readyPinned = () =>
    showReady() && me()?.ready !== true && !racing() && me() !== undefined;
  createEffect(() => {
    document.documentElement.toggleAttribute(READY_PINNED_ATTR, readyPinned());
  });
  onCleanup(() => document.documentElement.removeAttribute(READY_PINNED_ATTR));
  const s = () => props.room.settings;
  const maxPlayers = () => roomMaxPlayers(props.room);
  /** a private room over the open-room cap can't be listed (server: ROOM_TOO_LARGE_FOR_OPEN) */
  const tooLargeToOpen = () =>
    !props.room.open && props.room.players.length > MAX_PLAYERS;
  const lengths = (): readonly number[] =>
    s().mode === "time" ? TIME_MODE2 : WORDS_MODE2;
  const change = (patch: SettingsPatch): void => {
    if (!readOnly()) updateSettings(patch);
  };

  // the server allows 5 rerolls per 10 s and drops the rest silently
  const [rerollCooling, setRerollCooling] = createSignal(false);
  let rerollTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(rerollTimer));
  const reroll = (): void => {
    rerollName();
    setRerollCooling(true);
    rerollTimer = setTimeout(() => setRerollCooling(false), REROLL_COOLDOWN_MS);
  };

  // opponents' race frames, so the first race frame never waits on them
  createEffect(() => {
    if (!isFlagEnabled("opponentDogs")) return;
    prefetchCharacters(
      props.room.players.filter((p) => p.id !== myId()).map((p) => p.character),
      ["idle", "left", "right", "winnerSmall"],
    );
  });

  /** slot number badge when someone else has the same dog */
  const sharesDog = (id: string): boolean => {
    const dog = props.room.players.find((p) => p.id === id)?.character;
    return props.room.players.some((p) => p.id !== id && p.character === dog);
  };

  const copyInvite = (): void => {
    navigator.clipboard
      .writeText(link())
      .then(() => showSuccessNotification("Invite link copied"))
      .catch(() => showErrorNotification("Could not copy the invite link"));
  };

  const startHint = (): string => {
    if (racing()) return "a race is running · ready up once it ends";
    if (away()) return "the others are on the results screen";
    if (props.room.players.length < 2) return "waiting for someone to join";
    if (!canStartRace(props.room, myId() ?? "")) {
      return isHost() ? "waiting for everyone to ready up" : "";
    }
    return "everyone is ready";
  };

  return (
    <div
      class={cn(
        "grid min-w-0 grid-cols-[minmax(0,1fr)] gap-6 max-sm:gap-4 max-xxs:gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:grid-cols-[3fr_2fr]",
        LEFT_ROWS[(characterSelectOn() ? 1 : 0) + (accessoriesOn() ? 1 : 0)],
      )}
      data-testid="mp-lobby"
      data-ready-pinned={String(readyPinned())}
    >
      <section class={cn(CARD, LEFT_CARD)}>
        <Show
          when={openRoomsOn()}
          fallback={<div class={LABEL}>private match</div>}
        >
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class={LABEL}>
              {props.room.open || openingRoom()
                ? "open match"
                : "private match"}
            </div>
            <Show
              when={isHost()}
              fallback={
                <span
                  class={cn(
                    "rounded-full px-3 py-0.5 text-xs font-(--font)",
                    props.room.open ? "bg-main text-bg" : "bg-bg text-sub",
                  )}
                  data-testid="mp-open-badge"
                >
                  {props.room.open ? "open" : "private"}
                </span>
              }
            >
              <label
                class={cn(
                  "flex items-center gap-2 text-sm text-sub",
                  tooLargeToOpen()
                    ? "cursor-not-allowed opacity-60"
                    : "cursor-pointer",
                )}
              >
                <input
                  type="checkbox"
                  role="switch"
                  class={cn(
                    "size-4 shrink-0 accent-main",
                    tooLargeToOpen()
                      ? "cursor-not-allowed ring-1 ring-sub/50"
                      : "cursor-pointer",
                  )}
                  data-testid="mp-open-toggle"
                  checked={props.room.open}
                  disabled={props.room.phase !== "lobby" || tooLargeToOpen()}
                  aria-describedby={
                    tooLargeToOpen() ? "mp-open-too-large" : undefined
                  }
                  onChange={(e) => {
                    const open = e.currentTarget.checked;
                    // show the server's state until room:state confirms
                    e.currentTarget.checked = props.room.open;
                    setRoomOpen(open);
                  }}
                />
                {"List in Open Rooms: anyone can see this room's code and join"}
              </label>
            </Show>
          </div>
          <Show when={isHost() && tooLargeToOpen()}>
            <div
              id="mp-open-too-large"
              class="text-sm text-sub"
              data-testid="mp-open-too-large"
            >
              Open rooms hold up to {MAX_PLAYERS} players
            </div>
          </Show>
        </Show>
        <div class="flex flex-wrap items-center gap-4 max-sm:gap-3 max-xxs:gap-2">
          <div
            // 8 letter-spaced chars: shrink with the viewport on phones; below
            // 331px smaller still, so the copy button fits on the same row
            class="grow rounded bg-bg px-5 py-3 text-4xl font-(--font) tracking-[0.3em] whitespace-nowrap text-text max-sm:px-3 max-sm:py-2 max-sm:text-[length:clamp(1.25rem,calc((100vw_-_6rem)/6.5),2.25rem)] max-sm:tracking-[0.15em] max-xxs:text-[length:calc((100vw_-_9.5rem)/7)]"
            data-testid="mp-room-code"
          >
            {props.room.code}
          </div>
          <Button
            fa={{ icon: "fa-link" }}
            class="px-5 py-3 max-xxs:min-h-11 max-xxs:min-w-11 max-xxs:self-stretch max-xxs:px-3"
            dataset={{ "data-testid": "mp-copy-invite" }}
            onClick={copyInvite}
          >
            {/* below 331px just the icon, beside the code */}
            <span class="max-xxs:sr-only">copy invite</span>
          </Button>
        </div>
        <div class="text-sub">
          share the code or link · up to {maxPlayers()} typists ·{" "}
          <span class="text-main" data-testid="mp-settings-summary">
            {settingsSummary(s())}
          </span>
        </div>
      </section>

      <section class={cn(CARD, PLAYERS_CARD)}>
        <Show when={away()}>
          <div
            class="rounded bg-bg px-4 py-3 text-sub"
            data-testid="mp-sitting-out"
          >
            <Fa icon={racing() ? "fa-flag-checkered" : "fa-trophy"} />{" "}
            {racing()
              ? "a race is running without you. ready up once it ends to join the next one."
              : "the others are on the results screen. ready up to join the next race."}
          </div>
        </Show>
        <Show when={me()}>
          {(p) => (
            <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
              <span class="text-sub">you are</span>
              <span
                class="max-w-full min-w-0 truncate text-xl font-(--font) text-main"
                data-testid="mp-my-name"
                title={p().name}
              >
                {p().name}
              </span>
              <Show when={p().isCustomName !== true}>
                <Button
                  variant="text"
                  fa={{ icon: "fa-dice" }}
                  class="py-1 text-sm"
                  disabled={rerollCooling() || away()}
                  dataset={{ "data-testid": "mp-reroll" }}
                  onClick={reroll}
                >
                  {/* below 331px just the dice, so it fits beside the name */}
                  <span class="max-xxs:sr-only">new name</span>
                </Button>
              </Show>
              <Show when={lobbyNicknameEditable(props.room)}>
                <LobbyNickname me={p()} />
              </Show>
            </div>
          )}
        </Show>
        <div class={LABEL} data-testid="mp-player-count">
          players · {props.room.players.length}/{maxPlayers()}
          <Show when={botMixText(props.room.players)}>
            {(mix) => ` · ${mix()}`}
          </Show>
        </div>
        <ul
          class={cn(
            "grid",
            props.room.players.length > 4 ? "gap-1.5" : "gap-2",
          )}
          data-testid="mp-player-list"
        >
          <For each={props.room.players}>
            {(p) => (
              <li
                class={cn(
                  // wraps: pill + kick drop to a right-aligned 2nd line, never overlap the name
                  "flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 rounded bg-bg px-4",
                  props.room.players.length > 4 ? "py-2" : "py-3 max-sm:py-2",
                  !p.connected && "opacity-50",
                )}
                data-testid="mp-player"
                data-player-id={p.id}
                data-ready={String(p.ready)}
              >
                {/* dot..crown stay on one line (name truncates); status wraps below */}
                <span class="flex max-w-full min-w-0 items-center gap-3">
                  <span
                    class={cn(
                      "h-3 w-3 shrink-0 rounded-full",
                      playerBg(p.color),
                    )}
                  ></span>
                  <Show when={characterSelectOn()}>
                    <span
                      class="relative shrink-0"
                      title={characterName(p.character)}
                    >
                      <CharacterImage
                        character={p.character}
                        frame="head"
                        accessory={playerAccessory(p)}
                        class="h-7 w-8"
                        testId="mp-player-character"
                      />
                      <Show when={sharesDog(p.id)}>
                        <span
                          class={cn(
                            "absolute -right-1.5 -bottom-1 grid h-4 min-w-4 place-items-center rounded-full px-0.5 text-[0.625rem] leading-none font-bold text-bg",
                            playerBg(p.color),
                          )}
                          aria-hidden="true"
                        >
                          {p.color.slice(3)}
                        </span>
                      </Show>
                    </span>
                  </Show>
                  {/* the bubble wraps under the name rather than squeezing it */}
                  <span
                    class={cn(
                      "flex flex-wrap items-center gap-x-1 gap-y-1",
                      isBot(p) ? "min-w-min" : "min-w-0",
                    )}
                  >
                    <span
                      class={cn(
                        "leading-tight font-(--font) text-text",
                        // humans keep the one-line truncate; bot names never shrink
                        // below min-content (halves may still wrap between them)
                        isBot(p) ? "min-w-min" : "min-w-0 truncate",
                      )}
                      title={p.name}
                      aria-label={isBot(p) ? displayName(p) : undefined}
                    >
                      <PlayerName player={p} />
                    </span>
                    <QuickChatBubble playerId={p.id} />
                  </span>
                  <Show when={p.id === myId()}>
                    <span class="shrink-0 text-sm text-sub">(you)</span>
                  </Show>
                  <Show when={p.id === props.room.hostId}>
                    <span
                      class="shrink-0 text-main"
                      title="host"
                      data-testid="mp-host-crown"
                    >
                      <Fa icon="fa-crown" />
                    </span>
                  </Show>
                </span>
                <span class="ml-auto flex max-w-full shrink-0 flex-wrap items-center justify-end gap-x-3 gap-y-1">
                  <Show
                    when={p.id !== props.room.hostId}
                    fallback={<span class="text-sm text-sub">host</span>}
                  >
                    <ReadyBadge player={p} racing={racing()} />
                  </Show>
                  <QuickChatMuteButton room={props.room} player={p} />
                  <ReportButton room={props.room} player={p} />
                  <KickButton
                    room={props.room}
                    playerId={p.id}
                    name={displayName(p)}
                  />
                </span>
              </li>
            )}
          </For>
        </ul>
        {/* right under the players, above quick chat: the first thing a joiner needs */}
        <Show when={showReady()}>
          <div
            class={cn(readyPinned() && READY_PINNED)}
            data-testid="mp-ready-wrap"
            data-pinned={String(readyPinned())}
          >
            <ReadyButton
              ready={me()?.ready === true}
              text="Ready"
              class={cn("w-full", readyPinned() && READY_PINNED_BUTTON)}
              disabled={racing()}
              onToggle={setReady}
            />
          </div>
        </Show>
        <QuickChat room={props.room} variant="lobby" />
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="text-sm text-sub" data-testid="mp-start-hint">
            {startHint()}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              text="leave"
              fa={{ icon: "fa-sign-out-alt" }}
              variant="text"
              dataset={{ "data-testid": "mp-leave" }}
              onClick={() => leaveRoom()}
            />
            <Show when={isHost()}>
              <ReadyCount {...readyCount(props.room)} />
              <Button
                text="start race"
                fa={{ icon: "fa-flag-checkered" }}
                class={cn(PRIMARY_BUTTON, "px-5")}
                disabled={!canStartRace(props.room, myId() ?? "")}
                dataset={{ "data-testid": "mp-start" }}
                onClick={() => startRace()}
              />
            </Show>
          </div>
        </div>
        <CharacterImage
          character={myCharacter()}
          frame="idle"
          accessory={myAccessory()}
          class="mx-auto mt-2 h-36 w-36"
        />
      </section>

      <Show when={characterSelectOn()}>
        <CharacterPicker
          selected={me()?.character ?? DEFAULT_CHARACTER}
          locked={me()?.ready === true || racing()}
        />
      </Show>

      <Show when={accessoriesOn()}>
        <section class={cn(CARD, LEFT_CARD)} data-testid="mp-accessory-card">
          <AccessoryPicker
            selected={myAccessory()}
            onSelect={setAccessory}
            locked={me()?.ready === true || racing()}
            seasonName={getActiveSeason()?.name}
          />
        </section>
      </Show>

      <section class={cn(CARD, LEFT_CARD)} data-testid="mp-settings">
        <div class="flex items-center justify-between">
          <div class={LABEL}>race settings</div>
          <Show when={readOnly()}>
            <div class="text-sm text-sub">
              <Fa icon="fa-lock" /> host picks
            </div>
          </Show>
        </div>
        <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div class="flex">
            <OptionButton
              text="time"
              active={s().mode === "time"}
              disabled={readOnly()}
              testId="mp-mode-time"
              onClick={() => change({ mode: "time" })}
            />
            <OptionButton
              text="words"
              active={s().mode === "words"}
              disabled={readOnly()}
              testId="mp-mode-words"
              onClick={() => change({ mode: "words" })}
            />
          </div>
          <div class="flex">
            <For each={lengths()}>
              {(n) => (
                <OptionButton
                  text={String(n)}
                  active={s().mode2 === n}
                  disabled={readOnly()}
                  testId={`mp-length-${n}`}
                  onClick={() => change({ mode2: n })}
                />
              )}
            </For>
          </div>
          <div class="flex">
            <OptionButton
              text="punctuation"
              active={s().punctuation}
              disabled={readOnly()}
              testId="mp-punctuation"
              onClick={() => change({ punctuation: !s().punctuation })}
            />
            <OptionButton
              text="numbers"
              active={s().numbers}
              disabled={readOnly()}
              testId="mp-numbers"
              onClick={() => change({ numbers: !s().numbers })}
            />
          </div>
          <select
            class="max-w-full rounded bg-bg px-3 py-1.5 font-(--font) text-text disabled:opacity-100"
            data-testid="mp-language"
            aria-label="language"
            disabled={readOnly()}
            value={s().language}
            onChange={(e) => change({ language: e.currentTarget.value })}
          >
            <Show when={!LANGUAGES.some((l) => l === s().language)}>
              <option value={s().language}>{s().language}</option>
            </Show>
            <For each={LANGUAGES}>
              {(l) => <option value={l}>{l.replace(/_/g, " ")}</option>}
            </For>
          </select>
        </div>
      </section>
    </div>
  );
}
