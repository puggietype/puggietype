# 16-player private rooms — Increment 2 (frontend core)

Branch `feat/private-rooms-16` (worktree `/home/box/repos/pt-rooms16-fe`). Server side: `/home/box/repos/pt-rooms16-srv` same branch.

## Goal
Private rooms up to 16, open rooms / Quick Match stay at 8. Gated by client flag `privateRooms16` (default on) AND server feature `privateRooms16` (`privateRooms16On()` in store.ts).

## State
Done and committed. ts-check, test-fe (247 files / 4511 tests), build-fe, oxfmt --check, oxlint on changed files all pass.
No browser/visual pass done yet (16-row lobby/podium on 390x844 and 1280x800 only checked by reading CSS).

## Decisions
- `protocol.ts`: `MAX_PLAYERS = 8`, `MAX_PRIVATE_PLAYERS = 16`, `RoomState.maxPlayers?`, `roomMaxPlayers(room)` (invalid/missing → 8), `ROOM_TOO_LARGE_FOR_OPEN` (normal server error notification), `Features.privateRooms16?`.
- `race.ts` `withRoomDefaults` now keeps `maxPlayers` (it rebuilt the room and dropped unknown fields).
- opp9..opp16 in core.scss + puggie_dark/light + midnight_chow; all new colors AA on bg and subAlt of the puggie themes; self-tint % unchanged in every theme.
- `ui.ts`: `playerBg()`/`playerText()` fall back to `bg-sub`/`text-sub` for unknown colors; all components use them.
- `nearest-players.ts` (pure): >8 players only. Nearest 7 opponents by live rank distance (tie → the one ahead), slot order for dogs/carets, slot order fallback before any progress or if spectating. Progress bars: me + nearest 7 sorted by rank with `#N`, summary `your place #4 of 16 · showing nearest 8`. Dogs note `showing 7 nearest of 15`. <=8 players: untouched paths.
- Lobby: `players · N/{max}`, `up to {max} typists`; host's Open switch disabled with `Open rooms hold up to 8 players` when private and >8.
- RaceHome/VisibilityChoice: capacity hints (`· up to 16` / `· up to 8`) only when `privateRooms16On()`.
- Podium: winner image shrinks when >8 results; list already scrolls.

## Files
src: protocol.ts, feature-flags.ts, store.ts, race.ts, self-highlight.ts, nearest-players.ts (new), components/{ui.ts, Lobby, OpponentCarets, OpponentDogs, Podium, RaceHome, RaceProgressBars, VisibilityChoice}.tsx, styles/{core.scss, tailwind.css}, static/themes/{puggie_dark, puggie_light, midnight_chow}.css.
tests: new `__tests__/multiplayer/{nearest-players,private-rooms16}.spec.ts`, `__tests__/components/multiplayer/LobbyCapacity.spec.tsx`; updated feature-flags, self-highlight (regex now covers opp1..16), race, RaceHome specs.

## Run / verify
```
flock /tmp/pt-qa-heavy.lock pnpm ts-check
flock /tmp/pt-qa-heavy.lock pnpm test-fe
flock /tmp/pt-qa-heavy.lock pnpm build-fe
cd frontend && ../node_modules/.bin/oxfmt --check src __tests__
```
Single specs: `cd frontend && node_modules/.bin/vitest run <path>` (packages must be built first; `pnpm test-fe` does that).

## Next steps
- Increment 3: static HTML/legal copy (creators.html, faq.html, guide/*.html, race-intro.html, legal/terms.md).
- Browser pass with a mocked 16-player room (docs/AGENT_BROWSER.md, `window.__mt`): lobby scroll vs pinned Ready bar, podium scroll + report menu, no horizontal overflow at 390x844 / 1280x800.
- e2e/multiplayer-8p.spec.ts still 8p only; consider a 16p e2e once server is deployed.

## Open questions
- Should Quick Match/open-room lists show capacity copy differently when the server flag is off? (currently unchanged)
- Old puggie_light opp colors (e.g. #11795a) are below AA on subAlt (pre-existing); fix separately?
