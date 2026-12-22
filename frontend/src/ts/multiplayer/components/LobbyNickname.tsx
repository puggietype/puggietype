import { createSignal, JSXElement, Show, untrack } from "solid-js";

import type { PlayerState, RoomState } from "../protocol";

import { Button } from "../../components/common/Button";
import { loadSavedNickname, nicknameRoomEligible } from "../private-nicknames";
import { NICKNAME_MAX_LENGTH } from "../protocol";
import { setNickname } from "../race";
import {
  browserStorage,
  lobbyNicknameError,
  lobbyNicknamePending,
  openingRoom,
  privateNicknamesOn,
} from "../store";

/** private, unlisted, bot-free lobby with the flag on: the only place a nickname can change */
export function lobbyNicknameEditable(room: RoomState): boolean {
  return (
    privateNicknamesOn() &&
    room.phase === "lobby" &&
    !openingRoom() &&
    nicknameRoomEligible(room)
  );
}

/** compact nickname field next to "you are ..." (Enter saves, blank or "use pug name" clears) */
export function LobbyNickname(props: { me: PlayerState }): JSXElement {
  // starts from the room's custom name, else the one this browser remembers
  const [value, setValue] = createSignal(
    untrack(() =>
      props.me.isCustomName === true
        ? props.me.name
        : loadSavedNickname(browserStorage("local")),
    ),
  );

  return (
    <div class="grid w-full min-w-0 gap-1" data-testid="mp-nickname-edit">
      <form
        class="flex min-w-0 flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setNickname(value());
        }}
      >
        <input
          // phones: narrower start so "use pug name" fits on the row from 390px
          // (below 331px: tick + "pug name", narrower still)
          class="w-40 max-w-full min-w-0 grow rounded bg-bg px-3 py-1.5 font-(--font) text-text placeholder:text-sub max-sm:w-24 max-xxs:w-20 max-xxs:px-1.5"
          data-testid="mp-nickname-field"
          aria-label="nickname for this private room"
          aria-describedby="mpLobbyNicknameError"
          aria-invalid={lobbyNicknameError() !== undefined}
          maxLength={NICKNAME_MAX_LENGTH}
          autocomplete="off"
          placeholder="nickname (optional)"
          value={value()}
          onInput={(e) => setValue(e.currentTarget.value)}
        />
        <Button
          type="submit"
          fa={{ icon: "fa-check" }}
          class="px-3 py-1.5 text-sm max-xxs:min-w-11"
          disabled={lobbyNicknamePending()}
          dataset={{ "data-testid": "mp-nickname-save" }}
        >
          {/* below 331px just the tick, so "pug name" fits on the row */}
          <span class="max-xxs:sr-only">save</span>
        </Button>
        <Show when={props.me.isCustomName === true}>
          <Button
            variant="text"
            fa={{ icon: "fa-undo" }}
            class="py-1 text-sm"
            disabled={lobbyNicknamePending()}
            dataset={{ "data-testid": "mp-nickname-clear" }}
            onClick={() => {
              setValue("");
              setNickname("");
            }}
          >
            {/* below 331px "pug name", so it fits beside the field */}
            <span>
              <span class="max-xxs:sr-only">use </span>pug name
            </span>
          </Button>
        </Show>
      </form>
      <p
        id="mpLobbyNicknameError"
        class="text-sm text-error empty:hidden"
        role="alert"
        data-testid="mp-nickname-edit-error"
      >
        {lobbyNicknameError()}
      </p>
    </div>
  );
}
