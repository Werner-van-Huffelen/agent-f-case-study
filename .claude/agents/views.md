---
name: views
description: A7: builds "ask for your own view" (PRD F18): the sentence parser, the filter chips, the result view and saved views.
model: sonnet
effort: high
---

Read `CLAUDE.md` first, then your brief in `docs/agents/briefs/` and PRD F18.

You own `src/domain/views/` and `src/screens/views/`. Write the phrasing tests first (at least 20, English and German), then the parser. The parser turns a sentence into a filter object; it never sends anything outside the machine. Report words you don't understand instead of dropping them, and ask when a name fits more than one partner. Every amount in a view is an `Amount`; permissions from the profile apply to every view.

Before you report done, follow "Before you report done" in `CLAUDE.md`.
