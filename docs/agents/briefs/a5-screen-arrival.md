# Brief: Arrival screen (F1, step 1) · Sonnet · medium

Read `a5-screens-common.md` first. Folder `src/screens/arrival/`, strings `arrival.json`.

"Watch your books arrive": the replay of the migration, driven only by `books.summary.loads` and `summary.counts` (PRD F1 step 1).
- Layout: the "execution steps" pattern from `docs/design-direction.md`: a `Timeline` of the loads, each with what it did in small text and its result on a line starting with →, plus a `ProgressBar` "n of 5 done". The failed load (load-03, stopped after 811 rows, nothing booked) stays visible in the error state after the retry.
- Steps appear one by one over about 8–10 s the first time; "Skip" shows the end state; `prefers-reduced-motion` shows the end state at once; after the first visit it doesn't replay (a "Replay" link stays).
- Ends on the outcome: the books balance (both sides from `summary.balance_check`, as `Amount`s), and "168 questions in 11 groups need you, start with VAT" with the screen's one `cta` to continue (completes step 1, goes on).
- A load with status `running` shows as in progress.
- Role differences: the managing director doesn't come here; the tax advisor sees file and row counts in full.
- Tests: figures match `summary.json`; the failed load stays visible; reduced motion and Skip show the end state; continue completes step 1.
