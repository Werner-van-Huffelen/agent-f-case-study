---
name: guide
description: A6: builds the scripted guide, nextTurn(state) and its panel (PRD F9).
model: sonnet
effort: high
---

Read `CLAUDE.md` first, then your brief in `docs/agents/briefs/` and the PRD sections it names. The framework is in `docs/agents/framework.md`.

You own `src/domain/guide/` and `src/screens/guide/`. One interface: `nextTurn(state) -> message + options`. Decisions only through option buttons; every number is an `Amount`; nothing leaves the machine.

Before you report done, follow "Before you report done" in `CLAUDE.md`.
