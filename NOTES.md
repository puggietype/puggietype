# NOTES — QA F-06: accessory overlay follows dog frames

## Goal
The accessory overlay takes the pose of the dog frame on screen (idle/blink, left/right/both, half frames, winner/winnerSmall) in Pug, OpponentDogs and CharacterImage. Drift is 0. Display-only: no storage, network, protocol or id changes.

## State
Done and committed on `feat/seasonal-accessories` (not pushed).

## Decisions
- New `accessories/AccessoryOverlay.tsx`. The item markup is built once per (character, accessory) with `renderAccessoryBody`. A frame change only updates the wrapper `<g data-accessory-pose transform>` attributes. Solid skips identical values, so a left→right swap makes no DOM write and typing never rebuilds the svg.
- `art.ts`: `accessoryPose(frame)` gives `rest | down | half | winner`. `accessoryPoseTransform(frame)` is precomputed per pose. `renderAccessorySvg` always wraps the item in a `<g data-accessory-pose>`.
- Async: the overlay takes its character (and, in CharacterImage, its frame) from the loaded resource value, so the dog and the item swap in the same tick.

## Files
- src/ts/accessories/art.ts, src/ts/accessories/AccessoryOverlay.tsx (new)
- src/ts/components/pages/test/Pug.tsx, src/ts/multiplayer/components/{OpponentDogs,CharacterImage}.tsx
- __tests__/accessories/art.spec.ts: drift-0 check against every shipped frame svg, plus pose families
- __tests__/accessories/overlay-frames.spec.tsx (new): renders Pug, OpponentDogs and CharacterImage and checks the transform changes per frame, the item node is kept, and async loads stay in sync

## Verify (from frontend/)
- `pnpm exec vitest run __tests__/accessories __tests__/components/multiplayer __tests__/components/pages/settings __tests__/components/pages/test __tests__/styles/dog-color.spec.ts` (48 files, 479 tests)
- `pnpm exec oxlint --type-aware --type-check --format agent <changed files>`

## Next / open
- Visual check in a browser was not done (out of scope for this task).
- CharacterImage callers (Lobby, RaceProgressBars, Podium, settings preview) all use static frames. They need no change beyond the shared component.
