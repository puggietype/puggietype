import { JSXElement } from "solid-js";

import { nextDailyParts } from "../../../daily/copy";

/** "next in 5h 12m · 4:00 PM your time", breaking only between the halves */
export function NextDaily(props: { nowMs: number }): JSXElement {
  const parts = () => nextDailyParts(props.nowMs);
  return (
    <>
      <span class="whitespace-nowrap">{parts().countdown} ·</span>{" "}
      <span class="whitespace-nowrap">{parts().time}</span>
    </>
  );
}
