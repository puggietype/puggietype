import { JSXElement } from "solid-js";

import type { PbSlot } from "../../../stats/derive";

import { setConfig } from "../../../config/setters";
import { Button } from "../../common/Button";

function applySlot(slot: PbSlot): void {
  setConfig("mode", slot.mode);
  if (slot.mode === "time") setConfig("time", Number(slot.mode2));
  if (slot.mode === "words") setConfig("words", Number(slot.mode2));
}

/** router link to the test page, switching to `slot`'s mode first */
export function StartTestButton(props: {
  text: string;
  slot?: PbSlot;
  variant?: "text" | "button";
}): JSXElement {
  return (
    <Button
      href="/"
      router-link
      variant={props.variant ?? "button"}
      text={props.text}
      fa={{ icon: "fa-keyboard" }}
      class="min-h-11"
      onClick={() => {
        if (props.slot !== undefined) applySlot(props.slot);
      }}
    />
  );
}
