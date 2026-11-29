import { format } from "date-fns/format";
import { JSXElement, Show } from "solid-js";

import { getIsScreenshotting } from "../../../../states/core";

/** date and site mark on page screenshots */
export function ResultWatermark(): JSXElement {
  return (
    <Show when={getIsScreenshotting()}>
      {(_) => {
        // created per screenshot so the date is current
        const date = format(new Date(), "dd MMM yyyy HH:mm");
        return (
          // no account or snapshot name: a page screenshot never names the player
          <div
            class="col-span-full flex flex-wrap justify-end gap-x-[1em] text-[1.25rem] text-sub"
            data-testid="result-watermark"
          >
            <span>{date}</span>
            <span>|</span>
            <span>puggietype</span>
          </div>
        );
      }}
    </Show>
  );
}
