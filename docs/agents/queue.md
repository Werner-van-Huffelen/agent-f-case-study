# Work queue

Tickets to work through in order, starting with the next message after the usage limit resets ("work through the queue"). Each ticket gets the usual checks (tests, `npm run check`, a look in the browser), a commit, a push and a decision-log entry. A ticket marked **Ask first** stops for Werner before it changes anything.

Format: `- [ ] Q<n> · title` with the details indented under it. Done tickets get `[x]` and the commit.

## Already queued (from the session)

- [ ] Q1 · Finish and check the content and hierarchy pass
  - The pass stopped halfway on 26 Nov (usage limit). Its partial edits are uncommitted in `src/screens/` and `customers/*/strings/`. Resume the same agent (SendMessage) so it continues from where it stopped; if that isn't possible, start a new run on the same brief from the current files. Then click through home, To review, a group, arrival, hand-over and the guide for the finance lead, the tax advisor and the managing director. Commit.
- [ ] Q2 · Opus reviewer on wave 3
  - Review the screens, the integration and the content pass (the diff since the wave 2 fixes, commit `69adddc`). Fix must-fixes with a Sonnet run; save the review in `docs/agents/reviews/wave3.md`.
- [ ] Q3 · End-to-end journey test (Playwright)
  - Add Playwright as a dev dependency, one test from sign-in to sign-off for the finance lead, and `npm run test:e2e`. **Ask first** if a browser download is needed.

## Werner's tickets

<!-- Add tickets below, Q4 onwards. -->

- [ ] Q4 · Step 1 becomes "Your books are in", ending in a summary (after Q1, which touches the same screen)
  - Rename step 1 from "Watch your books arrive" to **"Your books are in"** everywhere: onboarding step title, sidebar "Getting started" text, breadcrumb, guide, both profiles' strings, the PRD (F1) and the customer document where it names the step.
  - After the replay of the loads, an **overview** of what came over, all figures from the data (none typed into code), each opening its lineage or list:
    - **Records by kind:** 1,280 sales invoices, 40 credit notes, 450 supplier invoices; 101 customers, 60 suppliers; 1,362 bank transactions (1,329 matched); 25 accounts.
    - **What happened on the way:** 1,877 rows read, 72 duplicates removed, 17 invoices corrected by a later export, 0 rows rejected; the failed load and its retry.
    - **Open topics by urgency:** Do now, Next, Can wait (counts from the urgency labels, today 2 / 140 / 26), with the tiers behind them, and "found while checking" (4). The Do now count leads, with the screen's one coral button to start on them.
  - Follow the "Less text, clear hierarchy" rules in `CLAUDE.md`: figures first, labels short, explanations on demand. Figure cards for the totals, a compact table or list for the kinds.
  - Roles: the tax advisor sees the full counts (and file names); the managing director doesn't come to this step.
  - Tests: every figure matches the data; the urgency counts match `scoreQuestions`; the old name appears nowhere.
