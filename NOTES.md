# NOTES — feat/private-nicknames-ready (PR #101)

## Goal
Phones (<721px), lobby Ready bar pinned (non-host, not ready): floating buttons sit above the bar; first screen's selectable controls not covered; everything reachable by scroll. Desktop unchanged.

## State
Done, committed in 5cfdf60. Not pushed.

## Decisions
- Lobby toggles `html[data-ready-pinned]`, removed on cleanup. The `ready-pinned:` Tailwind variant in tailwind.css only applies below sm. `--ready-bar-h` is set in media-queries.scss.
- A variant instead of scss overrides, because Tailwind's utilities layer beats custom scss.
- `#app` gets bottom padding while pinned: bar + 2rem, or + 4.75rem on touch for the command button.
- Compact bar: 0.5rem padding and a 48px Ready button, so the bar is 65px plus the safe area.
- The dog grid is 4×2 down to 312px and 2×4 below that. Tiles are 56px below 344px. The keyboard `cols` uses the same 312px query.
- Tighter spacing on phones only. RacePage uses `:has(mp-lobby)` for pt-4.
- The settings mode buttons go under the bar at 320×667. This is OK because they are read-only for non-hosts.

## Files
Lobby.tsx, CharacterPicker.tsx, RacePage.tsx, ScrollToTop.tsx, Overlays.tsx, tailwind.css, media-queries.scss, CharacterPicker.spec.tsx, LobbyNickname.spec.tsx

## Verify
- `pnpm --filter @monkeytype/frontend test`: 4224 pass
- ts-check: ok
- oxlint on changed files: ok
- prod build: ok
- Manual check: dev server, mock the room via `__mt.setSignal`, at 320×667, 375×667 and 390×844 with touch on. Dismiss the consent banner first.

## Next / open
- Scroll-to-top can still overlap the right end of the last footer links. That happened before this change too.
- Real-device check (iOS safe area) not done.
