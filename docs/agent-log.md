# Agent log

How I used AI agents on this case: how I split the work, what context I gave them, what they got wrong and how I caught it. The method is in the [agent framework](agents/framework.md); the decisions and corrections are in the [decision log](decision-log.md). Transcripts are in [`agents/transcripts/`](agents/transcripts/).

---

## Summary

*Written at the end, from the runs below.*

- **How I split the work:** [[ ]]
- **What context I gave them:** [[ ]]
- **What they got wrong, and how I caught it:** [[ ]]
- **What I'd do differently:** [[ ]]

## Plan versus what happened

*The plan is the waves in [framework.md](agents/framework.md), section 3.*

| Plan | What happened |
|---|---|
| Four waves, each gated before the next | Waves 1 and 2 went as planned. Wave 3 grew from the briefs into about 22 queue items from my walkthroughs (decisions #99 to #129). Wave 4's end-to-end journey was built early, during wave 3, to catch bugs. |
| Five checks per gate | Wave 3 passed tests, the automated checks, two Opus reviews and the browser verifier. My own review of copy, patterns and screens, and the transcript read, are still open. |
| One run per screen, agents in their own folders | Mostly. Later runs crossed folders (shell, state, lineage) because features did; worktrees and merges handled the overlap, with three small conflicts. |
| A fresh lead session per wave | Not followed: one long lead session ran all waves, compacted along the way. It kept context between my walkthroughs; it cost more per turn. |
| Model per job (Opus for domain and review, Sonnet for screens, Haiku for checks) | Followed. |
| Agents write copy, I review it | Followed for writing; my review is still to come. |
| One lead session, workers in their own folders | From 28 Nov, parallel sessions next to the lead: UI refinement, the end-to-end tests, the customer document, the walkthrough script and the application video. Each owned its own files; the lead relayed asks between them, and decision numbers collided often, so each session renumbers to the log's highest + 1. |

---

## Runs

### Run 0 · Planning · 25–26 Nov · lead agent (Claude Code, Opus)

**Brief:** read the brief and every file in the engine output, research Agent F, and come up with a plan as a senior staff product designer; interview me where things were unclear.

**Context given:** the brief, the Drive folder, my migration experience from a previous role, my design system, a Dribbble reference video, and my answers to its questions.

**Delivered:** `PLAN.md` (data findings, journey, design system mapping, the guide), the [customer document](customer-document.md), the [PRD](prd.md), the [decision log](decision-log.md), this framework and `CLAUDE.md`.

**What I decided myself, against or beyond the agent:** using my own design system (#5), adding a conversational guide that the agent's plan had rejected (#10), keeping a PRD (#13), the any-company stretch goal (#14), dropping the agent's setup-time target (#15). Full list in the decision log.

**What went wrong, and how it was caught:** C1–C4 in the decision log. The most useful: the agent said the 168 questions came down to "9 decisions" before counting properly (C1), and data analysis found 4 overpayments the engine never asked about (C4), which became a feature (F5).

**Transcript:** [[ to export, redacted ]]

### Run 1 · Lead · 26 Nov · Opus 5.5 (planning session)

**What:** scaffolded the project (Vite 8, React 19, TypeScript, Vitest 5), wrote the rule checks (`scripts/check.mjs`) and imported the design system with a script (`scripts/import-design-system.mjs`): 16 component folders, `galvany-` renamed to `ds-`, 842 colour values replaced by 116 CSS variables, Inter as the font. No agent and no credits for the import.
**What went wrong, and how it was caught:** C5 (a Vitest version that bundled an older Vite; caught by the type check).

### Run 2 · A1 Data · 26 Nov · Sonnet 5.5 · high

**Brief:** [a1-data.md](agents/briefs/a1-data.md). **Features:** F15.
**Delivered:** `src/data/` (types, the API functions, the money module in integer cents via BigInt) and 6 reconciliation test files, 54 tests, written before the code. About 100k tokens, 18 tool calls, 3 minutes.
**Gates:** tests and `npm run check` passed, rerun by the lead. Reviewer and Werner's review still to come.
**What it found:** the brief itself was wrong about receivables (C6): the lead's analysis said the €5.2M was net of credit notes, and A1's tests showed it leaves them out. It also refined C3 (three decisions about USD invoices with amounts labelled EUR), and found that postings live only on invoices and bank transactions come only from the retried load.
**What I changed after review:** [[Werner]]
**Transcript:** [[to export, redacted]]

### Run 3 · A2b Components · 26 Nov · Sonnet 5.5 · medium

**Brief:** [a2b-components.md](agents/briefs/a2b-components.md). **Features:** F16.
**Delivered:** the 8 type errors in the imported components fixed; 11 new components (Tabs, SlideoutPanel, CommandPalette, Breadcrumb, Alert, Timeline, Modal, Checkbox, Tooltip, EmptyState, Skeleton), each with a test; a shared dialog hook; a gallery at `?gallery`. 83 tests in total. About 124k tokens, 14 tool calls, 4 minutes.
**Gates:** tests and `npm run check` passed, rerun by the lead. Not yet looked at in a browser; reviewer and Werner's review still to come.
**Choices it made where the patterns were silent:** the Modal opens on Cancel so Enter never confirms by accident; the SlideoutPanel doesn't trap focus, so the content beside it stays usable; Timeline steps always carry a text status, never colour alone.
**What went wrong, and how it was caught:** C7 (edited a file outside its folders, and reported it).
**Transcript:** [[to export, redacted]]

### Run 4 · A2b Amount · 26 Nov · Sonnet 5.5 · medium

**Brief:** [a2b-amount.md](agents/briefs/a2b-amount.md). **Features:** F7, F16.
**Delivered:** `Amount`, the only way an amount appears on screen: currency always shown, a button only when it can open its lineage, `provisional` and `unknown` states (unknown never shows 0), tabular figures. 8 tests; 91 in total. About 82k tokens, 9 tool calls, 1 minute.
**What it found:** the lead's move of the project broke `npm run check` (C8). It reported it instead of editing a file outside its brief.
**Open point for the reviewer:** with an accessible `label`, a provisional amount may not announce that it is provisional.
**Transcript:** [[to export, redacted]]

### Run 5 · Lead · 26 Nov · visual check

Opened the gallery in the browser: no console errors; Timeline keeps the failed load visible with a text status; Alerts, Tabs and Breadcrumb render; ⌘K opens the command palette and Esc closes it.

### Run 6 · Reviewer · 26 Nov · Opus 5.5 · high

**Brief:** the review prompt asked for what looks right and isn't, in money, tests, data exposure, neutrality, accessibility, the rules and the check script; diff only. **Output:** [reviews/wave1.md](agents/reviews/wave1.md). About 131k tokens, 23 tool calls, 4 minutes.
**What it caught:** 3 must-fixes and 8 should-fixes that tests and checks had passed (C9). Nothing serious in the money maths or personal data; it verified the money exactness test really catches a float path.

### Run 7 · A2b and A1 fix runs · 26 Nov · Sonnet 5.5 · medium, in parallel

**Delivered:** all components findings (accessible names, a dialog stack so Esc closes only the top dialog, Modal safe while confirming, alignment, unknown states, palette amounts through `Amount`, a development-only gallery with made-up values, tab and tooltip fixes) and the data findings (receivables test states the three real figures, postings equal booked gross for all 1,770 invoices, the API returns copies). 107 tests. About 101k and 72k tokens.
**Gap left:** an `Amount` with an invalid currency and no `stateLabel`, bypassing the types, shows a silent dash.

### Run 8 · Lead · 26 Nov · check script and Werner's change

**What:** widened `npm run check` (finding 8) with a baseline for imported code; Werner asked for alert outlines in their icon colour (decision #39).
**Gates for wave 1:** 1 tests, 2 checks, 3 reviewer and 5 browser check passed. Gate 4, Werner's review, open.

### Run 9 · A4 Profile · 26 Nov · Sonnet 5.5 · medium · own worktree

**Brief:** [a4-profile.md](agents/briefs/a4-profile.md). **Features:** F13.
**Delivered:** profile loader and hand-written validator, `t()` with fallback and missing-key tracking, brand through CSS variables, role permissions (undefined roles get the most restrictive), the Nordlicht profile, a made-up second profile and a template, `npm run new-customer`. 146 tests. About 111k tokens, 24 tool calls, 3 minutes.
**Merged** into `main` by the lead after tests and checks; the reviewer runs on wave 2 once A3 is in. The lead renamed the made-up company to an obviously fictional name.

### Run 10 · A2b Gallery · 26 Nov · Sonnet 5.5 · medium

**Why:** Werner saw that the gallery showed only the new components, not buttons, the sidebar or tables (decision #50).
**Delivered:** every imported component the product needs, in ten categories with a table of contents; a note on what's left out; a list of nine components the product needs that neither the design system nor wave 1 has. No fixes were needed. About 112k tokens, 23 tool calls, 3 minutes.

### Run 11 · A3 Domain · 26 Nov · Opus 5.5 · high · own worktree

**Brief:** [a3-domain.md](agents/briefs/a3-domain.md). **Features:** F4, F5, F7.
**Delivered:** priority rules as data, grouping (168 questions into 11 groups, the zero-rated VAT-id group first), effect previews, the four findings detected from the data, lineage for an invoice, the open receivables and an account. 48 new tests, 194 in total. About 183k tokens, 46 tool calls, 13 minutes.
**What it found where data and rules disagree:** the engine suggests different accounts within one description, so the classification groups have no single suggestion; 2 of the 18 overpayments are USD, so money at stake keeps currencies apart; several option effects can't be derived because the data has no posting accounts for them.
**It also caught the lead (C11):** unexplained edits in its worktree from the lead's scrub script; it kept them out of its commit.

### Run 12 · Lead · 26 Nov · Agent F theme

Read agent-f.ai's colours, type and button styles in the browser and applied them as a generated theme layer (decision #51).

### Run 13 · Reviewer · 26 Nov · Opus 5.5 · high · wave 2

**Output:** [reviews/wave2.md](agents/reviews/wave2.md). About 158k tokens, 26 tool calls, 5 minutes.
**What it caught:** one must-fix that only a reviewer could see, because it sits between two agents' work: the profile's priority rules and the domain's rules had different shapes, built in parallel worktrees. A naive mapping in wave 3 would have sorted Tax by money and lost "VAT first". Plus 11 should-fixes, mostly edge cases for the next customer's data (a locale typo crashing every amount, effects claimed as derived that were guessed, keys that tie copy to tiers).
**Followed by:** two fix runs in parallel (A3 on the domain, A4 on the profile), and the lead making `npm run check` verify the generated theme.

### Run 14 · A3 and A4 fix runs · 26 Nov · Sonnet 5.5 · high and medium, in parallel

**Delivered:** A3: string keys by kind (no tier), a list of every key it emits, the credit-note finding on any mismatch, foreign-currency credit notes in lineage, direction checks on settling, no accounts read from free text, VAT only derived when the data shows it, missing-country grouped per partner, tax risks from the rules. A4: the profile uses the domain's rules type merged over the defaults, a test that a second profile reorders, locale validation, own-property `t()`, a missing-keys test that can fail, `new-customer` without races. About 147k and 94k tokens.
**Then the lead (C13):** per-key merge of the rules and validation of the new `taxRiskBasis`. 225 tests.

### Run 15 · A3 Urgency · 26 Nov · Sonnet 5.5 · high

**Brief:** [a3-urgency.md](agents/briefs/a3-urgency.md). **Feature:** F4 (decision #65).
**Delivered:** a score and label for all 168 questions (Do now 43, Next 99, Can wait 26), reasons on each, dependencies from shared references (4 questions wait on 2 master-data questions), VAT at risk computed from the data (€15,515.52 for the zero-rated case, at a rate derived from the books), payments before bookings, urgency rules mergeable and validated in the profile. 263 tests. About 188k tokens, 33 tool calls, 9 minutes.
**What the real scores showed:** all three classification groups come out as Do now (47–61), because their money at risk is the invoice amount and a batch is quick. That contradicts the model's intent (bookings can be corrected later); raised with Werner.

### Run 16 · A2b Components · 26 Nov · Sonnet 5.5 · medium · wave 3a

**Brief:** [a2b-wave3-components.md](agents/briefs/a2b-wave3-components.md) (decision #70).
**Delivered:** AppShell (landmarks, skip link, slots), ProgressBar (native progress, text value), FigureCard (Amount or count, a button only when it opens lineage), StepList (Done / Up next / Coming up, one group open, arrow keys), AskBox (Enter sends, Shift+Enter new line, chips); NavFeaturedCard shows its real progress. A "Product patterns" section in the gallery. 289 tests. About 112k tokens, 14 tool calls, 3 minutes.
**What it flagged:** the shell's sidebar wrapper and the design system's sidebar would nest two navigation landmarks. The lead added a `sidebarLandmark` option and a test; the check baseline shrank because the progress card lost its inline style.

### Run 17 · A5 App foundation · 26 Nov · Sonnet 5.5 · high · wave 3b

**Brief:** [a5-foundation.md](agents/briefs/a5-foundation.md).
**Delivered:** the app frame: profile and `t()` in React, one string file per screen area (a key defined twice fails validation), one store for role, onboarding progress, decisions with undo until sign-off, guide state and sign-off, kept per customer across a reload; a small navigator mirrored in the URL hash; the shell with real sidebar counts and "Getting started"; the welcome step with the role picker; placeholders for the other screens; permissions per role; loading and error states; `?customer=` to switch customer. 349 tests. About 236k tokens, 47 tool calls, 11 minutes.
**What it flagged:** two English strings hard-coded in design-system components (the sidebar's landmark label, the progress card's "Dismiss").
**Caught by the lead:** the dev server kept serving a stale `Navigation.ts` after the agent renamed it to `.tsx`, so the app didn't load in the browser although every test passed; a restart fixed it (C14).

### Run 18 · A5 Sidebar C · 26 Nov · Sonnet 5.5 · medium

**Brief:** [a5-sidebar-c.md](agents/briefs/a5-sidebar-c.md) (decision #85), plus three changes Werner asked for mid-run, passed to the agent because it owned the files (#86, #87).
**Delivered:** Home, "To review" ("2 do now"; "Decision record" for the tax advisor), sections Books (Invoices, Bank, Accounts), Contacts (Customers, Suppliers), Reports (VAT) with section headings as labelled groups in `SidebarNavigation`; five new placeholder views; the guide button back to outline; "Tap to switch role" under the role; "Start again" in the role overlay. 362 tests. About 116k tokens, 21 tool calls, 2 minutes.
**Checked by the lead in the browser:** finance lead, tax advisor and the overlay; the VAT icon swapped for a clearer one.

### Runs 19–24 · Wave 3b screens · 26 Nov · Sonnet 5.5 · six agents in parallel

**Briefs:** [common](agents/briefs/a5-screens-common.md), [arrival](agents/briefs/a5-screen-arrival.md), [home](agents/briefs/a5-screen-home.md), [decisions](agents/briefs/a5-screen-decisions.md) (high), [lineage](agents/briefs/a5-screen-lineage.md), [hand-over](agents/briefs/a5-screen-handover.md), [guide](agents/briefs/a6-guide.md) (high).
**Delivered:** the replay of the loads; the home screen with figure cards, what needs you, findings and the quick check; the To review screen with groups by urgency, evidence, effect before confirming, batch confirm, undo and the tax advisor's decision record; the lineage panel; hand-over and sign-off; the scripted guide (`nextTurn`) and its panel. Each agent owned one folder and one string file. 488 of 493 tests passed after the six; about 1.2M tokens in total, the decisions screen (304k) and the guide (273k) the largest.
**What parallel work left to integrate:** nine different lineage target shapes across the screens; old app tests clicking placeholder buttons; a float-maths hit; keys and exports the screens share. A lead question surfaced a decision for Werner: sign-off never blocks in the demo (#89).

### Run 25 · A5 Integration · 26 Nov · Sonnet 5.5 · high

**Brief:** [a5-integration.md](agents/briefs/a5-integration.md).
**Delivered:** one typed lineage target (`invoice`, `transaction`, `account`, `finding`, `total`) used by every screen, and lineage views for each; sign-off never blocks (#89); the guide floats on home and welcome (#75); the five old app tests rewritten against the real screens; the guide's keys in `emittedStringKeys()` and a key-coverage test across both profiles (no missing strings); labels linked to inputs in the design system's text fields. 533 tests.
**Not done:** no browser end-to-end test exists yet (no Playwright set up).

### Run 26 · A5 Content and hierarchy pass · 26–27 Nov · Sonnet 5.5 · high (stopped at the usage limit, resumed)

**Brief:** [a5-content-pass.md](agents/briefs/a5-content-pass.md), tightened twice by Werner (#94, #105, #106).
**Delivered:** visible words per screen cut to the budget (hand-over 553 → 80, arrival 170 → 79, To review 160 → 72, home 131 → 78, a 37-invoice group 333 → 81), details behind a new `Disclosure`, rows as title plus badge, the guide without repeated figures, all copy rewritten in Werner's clear-sentences style, the "{partner}" placeholder bug fixed, and a test that checks the word budgets and that no screen renders a "{…}" placeholder for both customers and all roles. 544 tests. About 387k tokens.
**What it flagged:** the effect of a decision moved behind a disclosure, against PRD F4; queued in Q7.

### Run 27 · Q6 Sidebar collapse · 27 Nov · Sonnet 5.5 · medium · own worktree

**Delivered:** a collapse control and ⌘\\ shortcut, a 64px icon rail with labelled icons, tooltips, count badges and the role avatar, auto-collapse when the guide opens below 1920px and restore when it closes, the manual choice remembered per customer, reduced-motion support, a collapsed template in the gallery. Merged by the lead into `main` without conflicts; 559 tests. Checked in the browser at 952px with the guide open: the rail appears on its own.

### Run 28 · Q3 End-to-end test · 27 Nov · Sonnet 5.5 · medium

**Delivered:** Playwright with Chromium, `npm run test:e2e`: the finance lead's journey from welcome to sign-off and the tax advisor's read-only record, in a real browser, finding elements by role and name. Stable over three runs.
**What it found:** Escape in the lineage panel opens the guide; sign-off shows "Finance lead (Finance lead)"; the native radio blocks clicks on the option cards. Queued as Q12.

<!--
Template for each run:

### Run <n> · <agent id> <name> · <date> · <model>

**Brief:** link to docs/agents/briefs/<file>.
**Features:** F<n>.
**Delivered:** what changed.
**Gates:** which passed first time, which failed.
**What went wrong, and how it was caught:** C<n> in the decision log.
**What I changed after review:**
**Transcript:** link.
-->

## Run 29 · Q8 + Q11 page layout after references 1 and 2 · Sonnet · high · 27 Nov

**Did:** removed the top bar and breadcrumb; sidebar without border on the canvas; content as a white card (`--ds-content`) with a hairline border; a shared `PageHeader` on every screen (title, muted line, search, Ask your guide, the page action), back links on group pages; figure cards with icon tiles; quieter tables with a `TableFooter`. Werner's two mid-run changes landed: the guide panel is a white card in every placement (#109), and the sidebar shows only the logo mark (#110).
**Got wrong / left:** the sidebar labels wrapped and spilled over the content card while the rail widened (the agent flagged it). I fixed it: the expanded content fades in after the width settles. Segmented controls, filter/sort and the row menu from reference 2 weren't built; no screen needs them yet.
**Caught by:** the agent's own report, then my check in the browser mid-animation.
**Checks:** 577 unit tests, `npm run check` clean, 2 e2e journeys pass.

## Run 30 · Q12 three bugs from the e2e test · Sonnet · main checkout · 27 Nov

**Did:** Escape on the lineage closes the guide too; no "Finance lead (Finance lead)" at sign-off; the radio input covers its card so the radio itself takes the click. Each with a test that fails without the fix.
**Got wrong / left:** reversed an earlier behaviour (guide back floating) without asking; it said so, and I logged it (#113).
**Checks:** 580 unit tests, check clean, 2 e2e pass.

## Run 31 · Q4 Your books are in · Sonnet · worktree · 27 Nov

**Did:** step 1 ends in a summary: what needs you (2 / 140 / 26, plus 4 found), what came over, on the way, the balance as lineage amounts; the replay behind "How it got here"; header CTA "Start with the 2 that need you".
**Got wrong / left:** the e2e journey still clicked the old Continue; I rewrote that part on merge. `guide.option.watchArrival` still has the old name (guide agent's file). The invoice counts open the Books placeholder.
**Checks:** 584 unit tests, check clean, 2 e2e pass, browser look at 1440.

## Run 32 · Q2 Opus review of wave 3 · Opus · read-only · 27 Nov

**Did:** 4 must-fix, 10 should-fix, 9 nits in `docs/agents/reviews/wave3.md`.
**Caught:** a real partner name typed into a test (in history since f51b844); confirm without the required pick on the unmatched receipts (same class as C15); IBANs and e-mails not masked (F12); invisible focus in the role switcher. Triage in #114.


## Run 33 · Review fixes on hand-over and home (Q2 items 5, 8, 9, 10, 13, 14) · Sonnet · worktree · 27 Nov

**Did:** the hand-over no longer counts open tax questions twice; open receivables on home are "Provisional" while questions are open; opening them from home completes step 4; quick-check answers live in app state (survive a reload, cleared by Start again, only for roles that can decide); sidebar focus rings in `--ds-primary`; e2e gains a reload, an undo and the managing director's one screen.
**Got wrong / left:** the new undo test used the old "Done 1" label; I fixed it on merge, along with a conflict in the initial-state test against the guide agent's `waiting` field. Reload is tested with the hash kept, not from `/`.
**Checks:** 603 unit tests, check clean, 4 e2e pass.

## Run 34 · Q7 → Q9 → Q14 → Q10 plus review fixes 2, 3, 11, 12 · Sonnet · worktree · 27 Nov

**Did:** Q9 To review (merged earlier, 7b53d3d); Q7 a composer for a typed VAT id (format check, no online check) and an editable simulated customer e-mail, a "waiting for a reply" state; Q14 an "Answered" list naming each payment and where it went, with the open question's payment shown first; Q10 suggestions from the data with their source, and a "Look it up" that only explains. Review fixes: record picker required before Confirm (C15's class), IBAN and e-mail masked by a new `MaskedValue`, payer hidden without bank rights, currency mismatch flagged. Paused mid-Q7 to bring Q9 forward on Werner's ask.
**Got wrong / left:** changed the urgency badge colours to Q5's mapping without being asked (in scope of Q5, kept). The Undo label changed and broke the e2e; I fixed it on merge. In the browser: the answered row shows a chevron and an arrow side by side, and dates are ISO, not 19.05.2026. The best-fit invoice and duplicate-VAT suggestions are only tested on synthetic records: the real data has no case for them.
**Checks:** 624 unit tests, check clean, 4 e2e pass, browser check of the 25 payments group.

## Run 35 · Q5 signal colours · Sonnet · main checkout · 27 Nov

**Did:** urgency colours on the guide tags, the sidebar badge (red while anything is Do now, amber for Next only, grey otherwise) and the arrival counts; a green Balanced and an amber Provisional badge on home; an amber warning badge per finding; a "Signal colours" section with the contrast table in the gallery (6.01 error, 5.17 warning, 5.36 success, 5.35 grey, 4.91 lowest), each ratio a test. Polish from my browser check: one arrow on answered rows, dates as 19.05.2026.
**Got wrong / left:** the finding badge is icon-only to stay in the home word budget (the title is the word). Load states on the arrival timeline unchanged.
**Checks:** 638 unit tests, check clean, 4 e2e pass, browser look at home.

## Run 36 · Q15 the review as one A2UI conversation · Sonnet · main checkout · 27 Nov

**Did:** a scripted agent emitting A2UI v1.0 surfaces (`@a2ui/react` / `@a2ui/web_core` 0.16.1) from a custom catalog of our components: the briefing, question cards in urgency order with suggestion, source, effect and answer buttons, one-go offers, answered rows with Undo, typed intents. No guide panel on the review pages; the tax advisor keeps the read-only record. The old FocusCard, GroupDetail and the guide's compose path are gone.
**Got wrong / left:** my browser check found "Start with Tax" leading to the one-go offers instead of the tax question, one-go offered for a non-batchable group and for a group waiting on tax, four strong buttons on one screen, and effect lines saying the same thing twice. All fixed in a second round. Paused once on the usage limit.
**Checks:** 638 unit tests, check clean, 5 e2e pass, browser walk from the briefing through the first answer.

## Run 37 · Q16 Books screens · Sonnet · worktree · 27 Nov

**Did:** Invoices, Bank, Accounts, Customers, Suppliers, VAT, each with a typed filter settable from outside (for the chat, #118), chips, count and total; totals match summary.json (open receivables 5.216.558,36 €, debits = credits, 1,329 of 1,362 payments matched). New lineage targets `partner` and `selection`, after I sent it back: its first version left filtered totals as Amounts that didn't open.
**Got wrong / left:** month and country names in German in the English UI; I fixed it on merge (`wordsLocale`). Home figure cards still open the lineage in place.
**Checks:** 715 unit tests on the branch; after merging with Q15, 837, check clean, 5 e2e pass; browser look on a side port.

## Run 38 · Q17 part 1 sentence-to-filter parser · Sonnet · worktree · 27 Nov

**Did:** `parseView` for EN and DE (amounts, ranges, months, quarters, partners by name with spelling slips, statuses, profile words), `describeFilter`, `applyFilter`, `countAndTotal`, role stripping; 122 tests including Werner's example sentence with three partners picked at runtime and six views recomputed from the data.
**Left:** "bookings", confidence and "last N days" aren't understood and are named back as unknown. "No payment found yet" maps to the engine's `overdue` status.

## Run 39 · Q17 part 2 chat overlay on every screen · Sonnet · main checkout · 27 Nov

**Did:** the guide as a hideable overlay (⌘/, Esc) on every screen but the review, replacing the side panel; a sentence sets the screen's filter, the reply shows chips, count and totals, "Show on X" for another screen, a question per ambiguous name; saved views under "My views"; "Show this view" in ⌘K. A2UI not used here: plain components, since the replies mutate local stores; it fits once a model streams replies.
**Got wrong / left:** my browser check found the reply's count (248) and total disagreeing with the table (250): the parser compared original currency, the screen booked euro. Now the reply uses the screen's own rows and measure, tested on five sentences. The VAT total didn't open lineage, and the guide's next question was appended after every reply; both fixed. The sidebar no longer auto-collapses. One partners test is flaky in isolated runs.
**Checks:** 883 unit tests, check clean, 6 e2e pass, browser check of the sentence on Invoices.

## Run 40 · Q18 wave 3 gate: review, verifier, transcript script, fixes · Opus / Haiku / Sonnet · 27 Nov

**Did:** Opus reviewed everything since 8875773 (`docs/agents/reviews/wave3b.md`: 2 must-fix, 7 should-fix, 9 nits). Haiku verified every screen in every role in Playwright with reduced motion (`tests/e2e/verify.spec.ts`). Sonnet wrote `scripts/export-transcripts.mjs` (scrubs IBANs, e-mails, partner names; flags paragraphs for Werner's read; nothing exported yet). A Sonnet fix run closed both must-fixes, all should-fixes and three nits, and put "Hand it over" in the sidebar.
**Caught:** the review thread batching questions whose "Waits on" was still open, with raw ids in "Why first?"; the chat adding `amount_affected` (null for the riskiest questions, wrong currency on three USD ones); the hand-over missing from the sidebar (verifier). I fixed nit 18 myself: a supplier's lineage counted only invoices while its row counted every payable.
**Left:** nits 10, 12 and 14 (dead variant and strings, raw dates in two lineage lines), 16 (what the managing director sees in "which one?", Werner's call), 17 (e-mail address check, needs copy).
**Checks:** 902 unit tests, check clean, 11 e2e pass.

## Run 41 · Q20 answers above the chatbox, context in the card · Sonnet · main checkout · 27 Nov

**Did:** the card holds the question as its title, one sand block (partner details, the suggestion and its source) and "Show the records"; above the chatbox, the suggested answer in coral, the other answers, "Contact <partner>", "Skip for now" and one-go offers; "Another country" activates the chatbox with auto-suggest (`AskBox` gained optional suggestions); typing a valid answer answers, anything else asks; context chips under the chatbox change per task.
**Got wrong / left:** the first version only showed Contact where the engine offers ask_customer (the VAT id question). Werner's spec had it on the country question, so it was added as a separate flow: a simulated e-mail per question type that marks the question as waiting, with no decision and no invented option. I gave the e-mail step its own lead line ("Check what changes, then confirm" didn't fit). A suggested answer records at once; typed or other answers show the effect, then Confirm (Werner to confirm). The old RecordPicker and composer kinds are unused but still in the catalog.
**Checks:** 925 unit tests, check clean, 11 e2e pass, browser check of the country question, Another country with auto-suggest, and Contact.

## Run 42 · Q21 the tax advisor's record as an audit report · Sonnet · main checkout · 27 Nov

**Did:** `RecordPending` before sign-off ("still being reviewed", N of 168 decided); `RecordReport` after it: the sign-off summary, "Left open at sign-off" in a warning box with provisional amounts, "Decisions that change VAT" derived from each answer's `decisionEffect` (`src/domain/vatImpact.ts`: a VAT account moves, or the country or VAT id is set; in this data only country and VAT id answers qualify), "Other decisions" with Show all. The invite moved into the sign-off dialog as a checkbox, stored in app state; nothing is sent.
**Got wrong / left:** unchecking the invite doesn't hide the report from the tax advisor (the role switcher is a demo tool). Left-open rows are per group, so their amounts open lineage only for a single record or partner. Over the word budget when many questions are open.
**Checks:** 952 unit tests, check clean, 11 e2e pass; browser: pending view, sign-off with the invite, the report after it.

## Run 43 · Q19 small clean-ups · Sonnet · main checkout · 27 Nov

**Did:** partner lists split on and/und/or and commas; candidates follow the sentence's target (customers for sales invoices, suppliers for supplier invoices, both otherwise, falling back to all); the unused guide panel variant and `sidebarGuideChoice` removed; 40 unread `decisions.*` strings removed; bank lineage dates and filter-line countries formatted; the review briefing reads "You start with N questions" so the frozen count reads as the start.
**Left:** the flaky books tests couldn't be reproduced; the fix loads the books before the wait and raises the wait ceiling to 10 s, because mounting the whole app is genuinely heavy. `fallbackTurn` and its strings are unused by the UI but left in the domain.
**Checks:** 965 unit tests three times in a row, check clean, 11 e2e pass; browser: "sales invoices of Weber Systeme AG and Becker Werk" sets both partners without asking.

## Run 44 · Q22 context questions that explain · Sonnet · main checkout · 27 Nov

**Did:** an `Explanation` catalog component and `agent/explain.ts`: "What changes in my books?" in five paragraphs per question type (what it touches with real figures, what the answer does, the VAT rule from `domain/taxRules.ts`, what the data can't tell, what happens next); "Why is this first?" with the score parts; "Why this answer?" with evidence, alternatives and confidence; asking twice points back. About 200 new strings.
**Got wrong / left:** sums over several invoices first opened the largest invoice's lineage; I sent it back twice until every sum opened a selection of exactly its rows (new `records` selection with net, VAT, gross, excess and difference). Customer type, VIES registration and proof of export aren't in the data; the explanations say so. The preview card still shows the generic unknowns line.
**Checks:** 986 unit tests, check clean, 11 e2e pass; browser: the Netherlands explanation.

## Run 45 · Q23 review layout and why-first · Sonnet · main checkout · 27 Nov

**Did:** the briefing as a full-width overview with a quiet divider, the conversation below; "Start the review" instead of "Start with Tax"; "Why is this first?" opens with the scoring model and the three labels' risk, all numbers from the profile, then the question's own points.
**Got wrong / left:** the agent pinned the chatbox with sticky positioning only, so with a short thread it sat right under the divider; I gave the page a minimum height of the window so the chatbox rests at the bottom, and removed its height measuring. The gallery still shows a hard-coded "Start with VAT".
**Checks:** 989 unit tests, check clean, 11 e2e pass; browser: the empty thread and the why-first reply.

## Run 46 · Q24 less text by default · Sonnet · main checkout · 27 Nov

**Did:** every review reply leads with a short answer and a `Glance` visual (score bars with points, the label badge, before/after "country: unknown → NL", counts, unlock links, a source line); the full explanation from Q22/Q23 sits in a closed fold, styled with a lead and muted detail. Repeated lead lines removed; word-budget tests per reply (45 words, 50 for why first).
**Got wrong / left:** the e2e journey failed at the lineage step; that was my own change (#135) landing in the same copy while the agent worked, not the agent's. I fixed the journey.
**Checks:** 994 unit tests, check clean, 11 e2e pass; browser: why first as a sentence, a badge and four bars.

## Run 47 · Q25 white cards in the content area · Sonnet · main checkout · 27 Nov

**Did:** every card and section inside the content card now uses `--ds-content` with a hairline border or spacing; the review's sand context block lost its fill (#127). Sand stays for the canvas, sidebar, states, fields, badges and the person's reply bubbles.
**Left:** the agent didn't open arrival, Bank, the review card or the tax advisor's report; I checked arrival, Bank and the review card in the browser.
**Checks:** 994 unit tests, check clean, 11 e2e pass.

## Run 48 · Q27 full-width dividers · Sonnet · main checkout · 27 Nov

**Did:** `--ds-shell-pad` and `--ds-shell-bleed` on the content card; the page-header line, the review divider and briefing rows, the table footer, home findings, decisions rows, the tax advisor's report rows and the lineage rows now bleed through their container's padding. Table rows and sidebar dividers were already full width.
**Checks:** 994 unit tests, check clean, 11 e2e pass; the agent measured divider edges in the browser, I looked at home.

## Run 49 · Q26 flaky books tests · Sonnet · main checkout · 27 Nov

**Did:** found the cause Q19 missed: the books load outside `act()`, so a test could click or type after the heading appeared but before the screen subscribed to its filter store, and the table stayed unfiltered ("expected '60 suppliers…' to contain '42 suppliers'"). `openScreen` now flushes effects once the heading is there; the 10 s wait went back to 1 s. No app code changed.
**Left:** the mechanism is inferred, not proven step by step: it failed only 2 times in about 25 runs before the fix.
**Checks:** full suite 5 of 5 and 4 concurrent runs, books folder 10 of 10; my own 2 more full runs passed; check clean, 11 e2e pass.

## Run 50 · German translation · Sonnet · main checkout · 28 Nov

**Did:** wrote German for every English string of `nordlicht` (1,585 keys across 13 areas) into new `<area>.de.json` files, so it never touched the English files I was editing at the same time. Formal "Sie", German accounting terms. It checked key sets and placeholders per area with its own script, and the profile tests pass.
**Wrong, and how it was caught:** its first `views.de.json` repeated the German that `views.json` already had (the sentence parser is bilingual), which made the profile invalid and blanked the app. I saw the blank page and the console error in the browser and messaged it; it deleted the file. It also flagged that the customer's vocabulary (`{vocab.invoice}`) is English only, so German endings on it read "invoiceen"; I replaced those placeholders with the German words.
**Left:** Werner reviews the copy; term choices to confirm: Voranmeldung for VAT return, Freigeben for sign off, Ausgangsrechnungen, Jetzt erledigen / Als Nächstes / Kann warten. The vocabulary is not language-aware yet.
**Checks:** profile and key-coverage tests pass; I switched the UI to German in the browser (sidebar, header, onboarding).

## Run 51 · Parallel sessions, review to sign-off polish · Opus lead, side sessions · main checkout · 28 to 30 Nov

**Did:** the lead built decisions 171 to 249 from Werner's walkthroughs: uploads (CSV and JSON read in the browser, a demo PDF) and the Your changes tab, the waiting card, the celebration and ease question, the e-mail and bank steps in onboarding, Settings with Company and Connections and a demo Plaid flow, Search and filter in place of the list search, Bank matching, and the Vercel deploy. Side sessions took UI refinement (merging the two searches, "all of them"), the end-to-end tests (bank balance and tax details in the hand-over checks), the customer document (draft 5, decision 250), the walkthrough script and the application video. Werner routed asks to whichever session owned the files.
**Wrong, and how it was caught:** decision numbers collided between sessions about ten times; caught on each write by recomputing the highest number. A stale focus loop stole focus from the sidebar and broke the e2e keyboard test; caught by the e2e run. Sign out only navigated, so a reload kept the role; caught in the browser. The Search and filter panel focused the filter field instead of the typing box; caught in the browser. Panel matching was built, then reverted at Werner's ask.
**Left:** Werner reviews the German copy and the reasons left as `[[ ]]` in the decision log.
**Checks:** 1,078 unit tests, check clean, 11 e2e pass; the deployed site opens on the sign-in page.

