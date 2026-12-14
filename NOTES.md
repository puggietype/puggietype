# NOTES: feat/seo-guide-upgrades

## Goal
Upgrade the three core guides so they can rank for their head queries and read as substantive content for AdSense:
- `/guide/wpm-accuracy`
- `/guide/home-row-finger-placement`
- `/guide/touch-typing-beginners`

## State
Done and committed (7 commits on top of 88a9709). Not pushed.

## Changes per page
- **Titles and descriptions**
  - Titles are 59–60 chars and descriptions 144–152 (the spec caps them at 155).
  - The h1 and Article headline contain the query.
  - og, twitter and JSON-LD match the meta description.
- **Lede** is a direct 2–3 sentence answer.
- **Start here** is an aside (`.startHere`) linking all three guides. The current page is marked with `aria-current`.
- **Dates** are set to 2026-12-14 in the visible date, dateModified and sitemap lastmod.
- **Diagrams**
  - wpm has `svg.scoreMap`, a worked example of WPM, raw and acc.
  - home-row has `svg.fingerMap`. It uses solid tints, finger numbers as the non-colour cue, home-key outlines and solid bump bars.
  - beginners has `svg.pathMap`, a 7-step learning path.
  - None of them use a circle, pattern or dasharray.
- **Drills**
  - wpm: a measure-your-baseline drill.
  - beginners: a day-one home-row pairs drill in custom mode.
  - home-row: the existing drills are unchanged.
- **FAQs**: 6 per page. The FAQPage JSON-LD was regenerated from the visible FAQ.
  - Merged answers were folded into the body.
  - The layout-switch question moved to the "Before you start" section on the beginners page.

## Site-wide changes
- `site-intro.html` links "the beginner's plan" and "the finger placement guide". The nav label is now "Home row finger placement".
- `guide/index.html` has a new "Start here" h2 before "Learn touch typing". The ItemList is untouched.
- `static-page.scss`: the old pattern/dot fingerMap CSS was replaced, and scoreMap, pathMap and startHere styles were added.

## Word counts (visible text in main, SVG excluded)

| Page | Before | After |
|---|---|---|
| wpm | 2066 | 2573 |
| home-row | 2438 | 2678 |
| beginners | 2869 | 3211 |

## How to verify
Run these from `frontend/`:
- `pnpm vitest run __tests__/guide-seo.spec.ts`. The new "core guides" block checks snippet lengths, FAQ count 4–6, no circle, ellipse, pattern or dasharray in `<main>`, and links between the three guides.
- `pnpm test`: 4069 tests pass.
- `pnpm oxlint --type-aware --type-check --format agent`: 163 errors, all pre-existing baseline (e.g. `scripts/character-svg.mjs`). None are in the changed files.
- Build from the repo root with `pnpm build-fe`. It passes.

## Gotchas
- Text inside SVGs counts toward the FORBIDDEN-words check in guide-seo.spec. Write "top row" in lowercase and avoid the bare word "top".
- In a fresh worktree, `pnpm test` fails with `@monkeytype/util/...` unresolved until workspace packages are built. Run `pnpm build-fe` first.
- The pug logo in `src/html/static-page/header.html` uses two `<circle>` eyes. They are site-wide branding, so I left them alone, and the no-dot test is scoped to `<main>`.

## Open questions
- Should the logo eyes (circles in the shared header) be changed to another shape, given the no-dots rule?
- PR #98 edits SiteIntro.tsx. The intro HTML edit here is small but may need a rebase.
