import { createResource, JSXElement } from "solid-js";

import type { AccessoryId } from "../../accessories/seasons";

import { AccessoryOverlay } from "../../accessories/AccessoryOverlay";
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
  // the overlay follows the frame that actually loaded (not the requested
  // one), so a prop change moves the dog and its accessory together
  const [svg] = createResource(
    () => [props.character, props.frame] as const,
    async ([character, frame]) => ({
      character,
      frame,
      svg: (await loadCharacterSvg(character, frame)) ?? "",
    }),
  );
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
        innerHTML={svg.latest?.svg ?? ""}
      ></div>
      <AccessoryOverlay
        character={svg.latest?.character}
        accessory={props.accessory ?? "none"}
        frame={svg.latest?.frame ?? props.frame}
      />
    </div>
  );
}
