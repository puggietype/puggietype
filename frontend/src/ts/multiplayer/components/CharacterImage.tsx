import { createResource, JSXElement, Show } from "solid-js";

import type { AccessoryId } from "../../accessories/seasons";

import { renderAccessorySvg } from "../../accessories/art";
import {
  loadCharacterSvg,
  type Character,
  type CharacterImageFrame,
} from "../../components/pages/test/character-frames";
import { cn } from "../../utils/cn";

/**
 * One dog frame, inlined so theme colours apply (outline = --pug-ink); full
 * colour in every theme (.dog-color, styles/character-color.scss).
 * Decorative unless `alt` is given. `accessory` stacks a seasonal overlay on
 * top (same viewBox as the frame).
 */
export function CharacterImage(props: {
  character: Character;
  frame: CharacterImageFrame;
  class?: string;
  testId?: string;
  alt?: string;
  accessory?: AccessoryId;
}): JSXElement {
  const [svg] = createResource(
    () => [props.character, props.frame] as const,
    async ([character, frame]) =>
      (await loadCharacterSvg(character, frame)) ?? "",
  );
  const overlay = (): string =>
    renderAccessorySvg(props.character, props.accessory ?? "none", props.frame);
  return (
    <div
      class={cn(
        "dog-color relative text-(--pug-ink) [&>div>svg]:h-full [&>div>svg]:w-full",
        props.class,
      )}
      data-testid={props.testId}
      data-character={props.character}
      role={props.alt !== undefined ? "img" : undefined}
      aria-label={props.alt}
      aria-hidden={props.alt === undefined ? "true" : undefined}
      data-accessory={props.accessory ?? "none"}
    >
      <div
        class="h-full w-full"
        // oxlint-disable-next-line solid/no-innerhtml -- same-origin static svg, sanitised by normalizePugSvg
        innerHTML={svg.latest ?? ""}
      ></div>
      <Show when={overlay() !== ""}>
        <div
          class="pointer-events-none absolute inset-0"
          // oxlint-disable-next-line solid/no-innerhtml -- svg built from constants in accessories/art.ts
          innerHTML={overlay()}
        ></div>
      </Show>
    </div>
  );
}
