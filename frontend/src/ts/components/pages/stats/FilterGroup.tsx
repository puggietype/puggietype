import { For, JSXElement } from "solid-js";

import { Button } from "../../common/Button";

/** a labelled row of toggle buttons, one pressed */
export function FilterGroup<T extends string | number>(props: {
  label: string;
  options: { value: T; text: string }[];
  value: T;
  onChange: (value: T) => void;
}): JSXElement {
  return (
    <div
      role="group"
      aria-label={props.label}
      class="flex flex-wrap items-center gap-1"
    >
      <span class="mr-1 text-sm text-sub" aria-hidden="true">
        {props.label}
      </span>
      <For each={props.options}>
        {(option) => (
          <Button
            variant="text"
            class="min-h-11 px-2"
            text={option.text}
            active={props.value === option.value}
            ariaPressed={props.value === option.value}
            onClick={() => props.onChange(option.value)}
          />
        )}
      </For>
    </div>
  );
}
