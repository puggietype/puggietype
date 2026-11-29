import { createSignal, JSXElement, onCleanup, Show } from "solid-js";

import { getAccountUser } from "../../../../../accounts/state";
import { hideModal, isModalOpen } from "../../../../../states/modals";
import { AnimatedModal } from "../../../../common/AnimatedModal";
import { resultCardAvailable } from "./availability";
import {
  createObjectUrlSlot,
  createResultCard,
  currentCardPayload,
  type ResultCard,
} from "./export";
import { loadShowHandle, saveShowHandle } from "./handle-pref";
import { RESULT_CARD_BUTTON_ID } from "./ids";
import { ResultCardActions } from "./ResultCardActions";

export function ResultCardModal(): JSXElement {
  const [showHandle, setShowHandle] = createSignal(loadShowHandle());
  const [card, setCard] = createSignal<ResultCard | null>(null);
  const [previewUrl, setPreviewUrl] = createSignal<string>();
  const [failed, setFailed] = createSignal(false);
  const preview = createObjectUrlSlot();
  let token = 0;

  const refresh = async (): Promise<void> => {
    const current = ++token;
    setFailed(false);
    const payload = currentCardPayload(showHandle());
    const next =
      payload === null
        ? null
        : await createResultCard(payload).catch((error: unknown) => {
            console.error("Error making result card:", error);
            return null;
          });
    if (current !== token || !isModalOpen("ResultCard")) return;
    setCard(next);
    setFailed(next === null);
    setPreviewUrl(next === null ? undefined : preview.set(next.blob));
  };

  const clear = (): void => {
    token++;
    preview.revoke();
    setPreviewUrl(undefined);
    setCard(null);
  };
  onCleanup(clear);

  return (
    <AnimatedModal
      id="ResultCard"
      labelledBy="resultCardTitle"
      modalClass="max-w-lg"
      beforeShow={() => {
        if (!resultCardAvailable()) {
          hideModal("ResultCard");
          return;
        }
        setShowHandle(loadShowHandle());
        void refresh();
      }}
      afterHide={() => {
        clear();
        document.getElementById(RESULT_CARD_BUTTON_ID)?.focus();
      }}
    >
      <h2 id="resultCardTitle" class="text-2xl text-sub">
        Result card
      </h2>
      <Show
        when={previewUrl()}
        fallback={
          <div
            class="grid aspect-square w-full place-items-center rounded bg-sub-alt text-sub"
            role="status"
          >
            {failed() ? "Could not make the card." : "Making your card…"}
          </div>
        }
      >
        {(url) => (
          <img
            src={url()}
            alt={card()?.alt ?? ""}
            width="1080"
            height="1080"
            class="aspect-square h-auto w-full rounded"
          />
        )}
      </Show>
      <Show when={getAccountUser() !== null}>
        <HandleCheckbox
          checked={showHandle()}
          onChange={(on) => {
            saveShowHandle(on);
            setShowHandle(on);
            void refresh();
          }}
        />
      </Show>
      <ResultCardActions card={card()} />
    </AnimatedModal>
  );
}

function HandleCheckbox(props: {
  checked: boolean;
  onChange: (on: boolean) => void;
}): JSXElement {
  return (
    <div class="grid gap-1">
      <label class="flex min-h-11 cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          class="h-5 w-5 shrink-0 accent-main"
          checked={props.checked}
          aria-describedby="resultCardHandleNote"
          onChange={(e) => props.onChange(e.currentTarget.checked)}
        />
        Show my PuggieType handle
      </label>
      <p id="resultCardHandleNote" class="text-sm text-sub">
        Optional, and off unless you turn it on. Remembered in this browser
        only.
      </p>
    </div>
  );
}
