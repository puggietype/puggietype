# NOTES — progress levels & badges (feat/progress-levels)
Goal: device-only levels + 12 badges from solo tests, on /stats + result note. Flag `progressLevels` (default on, needs personalStats).
State: done, committed, not pushed. Full write-up: /workspace/puggietype/ops/progress-levels-20261230/claude-notes.md
Key code: frontend/src/ts/progress/*, stats/storage.ts (applyProgress in saveResult/saveDailyBest, persistProgressBackfill), StatsProgress.tsx, ProgressResultNote.tsx.
Decisions: optional `progress` field in puggie-stats (STATS_VERSION 1); lazy backfill, no notify; result card label skipped.
Verify: from frontend `node_modules/.bin/vitest run __tests__/progress __tests__/components/pages/stats`; root `pnpm format-check ts-check test-fe build-fe` (lint-fe has 163 pre-existing errors).
Next: browser pass (320/375/390/1280, themes) per docs/AGENT_BROWSER.md; PR.
Open: rollback is unsafe for older strict-schema builds (kill via flag); bar fill low contrast on serika (decorative; text gives value).
