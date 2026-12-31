import { createMemo, JSXElement, Show } from "solid-js";

import type { CharacterImageFrame } from "../components/pages/test/character-frames";
import type { PugFrame } from "../components/pages/test/pug-frames";
import type { Character } from "../multiplayer/protocol";
import type { AccessoryId } from "./seasons";

import { cn } from "../utils/cn";
import {
  accessoryPose,
  accessoryPoseTransform,
  accessoryViewBox,
  renderAccessoryBody,
} from "./art";

/**
 * Seasonal accessory stacked on a dog frame (same viewBox), decorative and
 * click-through. The item markup is built once per dog + accessory; a frame
 * change only swaps the pose wrapper's transform attribute (paw frames share
 * one, half frames one, idle/blink one), so typing never rebuilds the svg.
 * Pass the character and frame of the dog actually on screen (the loaded
 * one), so the overlay moves in the same tick as the frame swap. Renders
 * nothing while `character` is undefined (frames still loading) or for none.
 */
export function AccessoryOverlay(props: {
  character: Character | undefined;
  accessory: AccessoryId;
  frame: CharacterImageFrame | PugFrame;
  class?: string;
  testId?: string;
  uiElement?: string;
}): JSXElement {
  const body = createMemo(() =>
    props.character === undefined
      ? ""
      : renderAccessoryBody(props.character, props.accessory),
  );
  return (
    <Show when={body() !== ""}>
      <div
        class={cn(
          "pointer-events-none absolute inset-0 [&>svg]:h-full [&>svg]:w-full",
          props.class,
        )}
        data-testid={props.testId}
        data-ui-element={props.uiElement}
        data-accessory={props.accessory}
      >
        <svg
          viewBox={accessoryViewBox(props.frame)}
          aria-hidden="true"
          style={{ "pointer-events": "none" }}
          data-accessory={props.accessory}
        >
          <g
            data-accessory-pose={accessoryPose(props.frame)}
            transform={accessoryPoseTransform(props.frame)}
            // oxlint-disable-next-line solid/no-innerhtml -- svg built from constants in accessories/art.ts
            innerHTML={body()}
          ></g>
        </svg>
      </div>
    </Show>
  );
}
