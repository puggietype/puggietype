import {
  createEffect,
  JSXElement,
  Match,
  on,
  onCleanup,
  Show,
  Switch,
} from "solid-js";

import { Button } from "../../components/common/Button";
import { Fa } from "../../components/common/Fa";
import { ageConfirmed } from "../age-gate";
import { MULTIPLAYER_ENABLED } from "../flags";
import {
  enterPrivateRoom,
  leaveQueue,
  leaveRoom,
  resumeSession,
} from "../race";
import {
  connectionStatus,
  inviteCode,
  queue,
  race,
  raceFinished,
  meInLobby,
  nicknameFlow,
  results,
  room,
  setInviteCode,
} from "../store";
import { AgeGate } from "./AgeGate";
import { Lobby } from "./Lobby";
import { NicknamePrompt } from "./NicknamePrompt";
import { Podium } from "./Podium";
import { QuickMatchQueue } from "./QuickMatchQueue";
import { RaceHome } from "./RaceHome";
import { RaceProgressBars } from "./RaceProgressBars";

export function RacePage(): JSXElement {
  // nothing connects before the 13+ confirmation
  createEffect(
    on(ageConfirmed, (confirmed) => {
      if (!confirmed || !MULTIPLAYER_ENABLED) return;
      if (room() === undefined && inviteCode() === undefined) {
        resumeSession();
      }
    }),
  );

  // navigating away gives up a Quick Match wait (no-op unless queued)
  onCleanup(leaveQueue);

  // /r/CODE: join (after the nickname prompt when private nicknames are on)
  createEffect(() => {
    const code = inviteCode();
    if (code === undefined || !ageConfirmed() || !MULTIPLAYER_ENABLED) return;
    setInviteCode(undefined);
    if (room()?.code === code) return;
    enterPrivateRoom({ kind: "join", code });
  });

  return (
    <div
      // phones: less header space above the lobby, so its first screen (all
      // 8 dogs) clears the pinned Ready bar and the buttons floating above it
      class="grid content-start gap-6 py-8 max-sm:has-[[data-testid=mp-lobby]]:pt-4 max-xxs:has-[[data-testid=mp-lobby]]:pt-2"
      data-testid="race-page"
    >
      {/* the page's only h1, before the race home's h2s; hidden so the layout stays */}
      <h1 class="sr-only">multiplayer typing race</h1>
      <Show
        when={MULTIPLAYER_ENABLED}
        fallback={
          <div class="text-center text-xl text-sub" data-testid="mp-disabled">
            multiplayer is not available right now
          </div>
        }
      >
        <Show when={ageConfirmed()} fallback={<AgeGate />}>
          <Show when={connectionStatus() === "reconnecting"}>
            <div class="text-center text-sub" data-testid="mp-reconnecting">
              <Fa icon="fa-circle-notch" spin /> reconnecting...
            </div>
          </Show>
          <Show
            when={room()}
            fallback={
              <Show
                when={nicknameFlow()}
                fallback={
                  <Show when={queue()} fallback={<RaceHome />}>
                    {(q) => (
                      <QuickMatchQueue state={q()} onCancel={leaveQueue} />
                    )}
                  </Show>
                }
              >
                {(flow) => <NicknamePrompt flow={flow()} />}
              </Show>
            }
          >
            {(r) => (
              <div class="grid gap-6">
                <Switch fallback={<Lobby room={r()} />}>
                  <Match when={meInLobby()}>
                    <Lobby room={r()} />
                  </Match>
                  <Match when={results()}>
                    {(res) => <Podium room={r()} results={res()} />}
                  </Match>
                  <Match when={race() && raceFinished()}>
                    <div class="grid gap-4" data-testid="mp-waiting">
                      <div class="text-center text-xl text-sub">
                        you finished! waiting for the others...
                      </div>
                      <RaceProgressBars />
                    </div>
                  </Match>
                  <Match when={race()}>
                    <div class="grid gap-4" data-testid="mp-left-race">
                      <div class="text-center text-xl text-sub">
                        a race is running without you
                      </div>
                      <RaceProgressBars />
                      <Button
                        text="leave the room"
                        fa={{ icon: "fa-sign-out-alt" }}
                        class="mx-auto px-5 py-3"
                        dataset={{ "data-testid": "mp-leave" }}
                        onClick={() => leaveRoom()}
                      />
                    </div>
                  </Match>
                </Switch>
              </div>
            )}
          </Show>
        </Show>
      </Show>
    </div>
  );
}
