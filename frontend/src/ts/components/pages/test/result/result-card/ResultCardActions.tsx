import { JSXElement, Show } from "solid-js";

import { Button } from "../../../../common/Button";
import {
  canShareCard,
  copyCard,
  downloadCard,
  shareCard,
  type ResultCard,
} from "./export";

/** Share (only when the browser can share a PNG file), Download, Copy image */
export function ResultCardActions(props: {
  card: ResultCard | null;
}): JSXElement {
  const canShare = (): boolean => {
    const card = props.card;
    return card !== null && canShareCard(card.file);
  };
  const buttonClass = "min-h-11 flex-1 px-4 max-[480px]:basis-full";

  return (
    <div class="flex flex-wrap gap-2">
      <Show when={canShare()}>
        <Button
          class={buttonClass}
          active
          text="Share"
          fa={{ icon: "fa-share-alt", fixedWidth: true }}
          dataset={{ "data-testid": "result-card-share" }}
          onClick={() => {
            const card = props.card;
            if (card !== null) void shareCard(card);
          }}
        />
      </Show>
      <Button
        class={buttonClass}
        text="Download"
        fa={{ icon: "fa-download", fixedWidth: true }}
        disabled={props.card === null}
        dataset={{ "data-testid": "result-card-download" }}
        onClick={() => {
          const card = props.card;
          if (card !== null) downloadCard(card);
        }}
      />
      <Button
        class={buttonClass}
        text="Copy image"
        fa={{ icon: "fa-copy", fixedWidth: true }}
        disabled={props.card === null}
        dataset={{ "data-testid": "result-card-copy" }}
        onClick={() => {
          const card = props.card;
          if (card !== null) void copyCard(card);
        }}
      />
    </div>
  );
}
