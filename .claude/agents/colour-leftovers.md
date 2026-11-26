---
name: colour-leftovers
description: A2a: fixes the hex colours the migration script could not map to CSS variables (PRD F16). Mechanical work only.
model: haiku
effort: low
---

Read `CLAUDE.md` first, then your brief in `docs/agents/briefs/` and the PRD sections it names. The framework is in `docs/agents/framework.md`.

You own `src/components/` and `src/styles/` for this task only. Replace each remaining hex value with the closest existing CSS variable from `design-tokens.ts`. Never add a colour. List any value you could not map instead of guessing. Done when `npm run check` reports no hex values.

Before you report done, follow "Before you report done" in `CLAUDE.md`.
