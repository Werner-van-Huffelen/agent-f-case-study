# Brief: Home screen (F1, step 2) · Sonnet · medium

Read `a5-screens-common.md` first. Folder `src/screens/home/`, strings `home.json` (and `findings.json` for the findings' copy).

"Understand what happened", then the home screen after the onboarding (PRD F1 step 2, F5, F3 detail).
- A short greeting with where they stand ("Step 2 of 5 · …"), then `FigureCard`s: open receivables (€5,216,558.36) with the €560,940.33 of open credit notes beside it as a finding (decision #67), open payables, the books balance, questions for you. Every figure opens its lineage.
- "What needs you": the To review groups by urgency label (Do now first) using `StepList` or a compact list, linking to the Decisions screen.
- "Found while checking": the four findings from `findings`, each with its amount and a link.
- The quick check at the end (decision #38): "Is this you?" (company name, chart of accounts, currency, migration start from `summary.customer`), "Here's who I found" (the users and roles) and the language; each with a ready answer so confirming is one click. A correction is recorded as a finding for the tax advisor, not silently changed; if the store has no action for it, keep it in the screen's state and say so in your report.
- A "Hand it over" entry (decision #85): visible once there are no Do now questions left, leading to the hand-over view.
- Panel: the guide floats on this screen (`floating` placement) — the shell sets placement; if it can't yet, say so.
- Roles: the managing director's version is this one screen: did it work, does anything need you (one line each), no decide or bank details; the tax advisor sees the figures and findings, read-only.
- Tests: figures from the data; findings listed; quick check confirms in one click; MD sees the short version.
