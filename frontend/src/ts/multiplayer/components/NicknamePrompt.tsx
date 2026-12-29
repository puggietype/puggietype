import { createSignal, JSXElement, onMount, Show } from "solid-js";

import { Button } from "../../components/common/Button";
import { Fa } from "../../components/common/Fa";
import { cn } from "../../utils/cn";
import { loadSavedNickname, nicknameLengthOk } from "../private-nicknames";
import { NICKNAME_MAX_LENGTH, NICKNAME_MIN_LENGTH } from "../protocol";
import { cancelNicknameEntry, submitNicknameEntry } from "../race";
import { browserStorage, myGeneratedName, type NicknameFlow } from "../store";
import { PRIMARY_BUTTON } from "./ui";

const INPUT =
  "w-full min-w-0 rounded bg-bg px-4 py-3 font-(--font) text-text placeholder:text-sub";

/**
 * Before a private room: pick a nickname for it, or play under the pug name. Only shown for
 * create, join by code and invite links (never Quick Match, bots or Open Rooms).
 */
export function NicknamePrompt(props: { flow: NicknameFlow }): JSXElement {
  const [value, setValue] = createSignal(
    loadSavedNickname(browserStorage("local")),
  );
  const connecting = (): boolean => props.flow.stage === "connecting";
  const sending = (): boolean => props.flow.stage === "sending";
  const tooShort = (): boolean => !nicknameLengthOk(value().trim());
  const errorText = (): string =>
    props.flow.error ??
    (tooShort() ? `use at least ${NICKNAME_MIN_LENGTH} characters` : "");
  const pugName = (): string => myGeneratedName() ?? "your pug name";
  const joinCode = (): string | undefined =>
    props.flow.entry.kind === "join" ? props.flow.entry.code : undefined;
  const verb = (): string =>
    props.flow.entry.kind === "create" ? "create room" : "join room";

  let inputRef: HTMLInputElement | undefined;
  onMount(() => inputRef?.focus());

  return (
    <section
      class="mx-auto grid w-full max-w-lg min-w-0 gap-4 rounded-lg bg-sub-alt p-6 max-sm:p-4"
      aria-labelledby="mpNicknameTitle"
      data-testid="mp-nickname-prompt"
      data-entry={props.flow.entry.kind}
    >
      <h2 id="mpNicknameTitle" class="text-xl text-text">
        {props.flow.entry.kind === "create"
          ? "create a private room"
          : "join a private room"}
        <Show when={joinCode()}>
          {(c) => (
            <span
              class="ml-2 font-(--font) tracking-[0.15em] text-main"
              data-testid="mp-nickname-code"
            >
              {c()}
            </span>
          )}
        </Show>
      </h2>
      <Show
        when={!connecting()}
        fallback={
          <div class="text-sub" data-testid="mp-nickname-connecting">
            <Fa icon="fa-circle-notch" spin /> connecting...
          </div>
        }
      >
        <form
          class="grid gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!tooShort()) submitNicknameEntry(value());
          }}
        >
          <label class="text-sm tracking-wide text-sub" for="mpNicknameInput">
            nickname for this room (optional)
          </label>
          <input
            id="mpNicknameInput"
            ref={(el) => (inputRef = el)}
            class={INPUT}
            data-testid="mp-nickname-input"
            maxLength={NICKNAME_MAX_LENGTH}
            autocomplete="off"
            placeholder={pugName()}
            aria-describedby="mpNicknameHelp mpNicknameError"
            aria-invalid={props.flow.error !== undefined || tooShort()}
            value={value()}
            disabled={sending()}
            onInput={(e) => setValue(e.currentTarget.value)}
          />
          <p id="mpNicknameHelp" class="text-sm text-sub">
            {NICKNAME_MIN_LENGTH}–{NICKNAME_MAX_LENGTH} characters, only for
            this private room. leave it blank to play as{" "}
            <span class="text-text">{pugName()}</span>.
          </p>
          <p
            id="mpNicknameError"
            class="min-h-5 text-sm text-error"
            role="alert"
            data-testid="mp-nickname-error"
          >
            {/* bg-bg pill: text-error on bg-sub-alt is 4.19:1 in puggie_light */}
            <Show when={errorText()}>
              <span class="rounded bg-bg box-decoration-clone px-1.5 py-0.5">
                {errorText()}
              </span>
            </Show>
          </p>
          <div class="flex flex-wrap items-center justify-end gap-3">
            <Button
              variant="text"
              text="back"
              dataset={{ "data-testid": "mp-nickname-cancel" }}
              onClick={cancelNicknameEntry}
            />
            <Button
              text={`play as ${pugName()}`}
              fa={{ icon: "fa-dice" }}
              class="max-w-full min-w-0 px-4 py-3 [overflow-wrap:anywhere]"
              disabled={sending()}
              dataset={{ "data-testid": "mp-nickname-guest" }}
              onClick={() => {
                setValue("");
                submitNicknameEntry("");
              }}
            />
            <Button
              type="submit"
              text={verb()}
              fa={{ icon: "fa-sign-in-alt" }}
              class={cn(PRIMARY_BUTTON, "px-5 py-3")}
              disabled={sending() || tooShort()}
              dataset={{ "data-testid": "mp-nickname-submit" }}
            />
          </div>
        </form>
      </Show>
    </section>
  );
}
