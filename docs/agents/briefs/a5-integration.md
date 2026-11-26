# Brief: A5 Integration · wave 3b · 26 Nov 2026

**Goal:** make the six screens built in parallel work as one product. You may touch every folder for these fixes; keep each change small and say what you changed.

## 1. One lineage target type (the main job)

The screens open lineage with different target shapes; the panel only knows `invoice`, `openReceivables` and `account`. In use today:
- home: `{kind:'total', id:'receivables'|'creditNotes'|'payables'|'balance'}`, `{kind:'finding', id}`
- arrival: `{kind:'balance_check', id:'debits_eur'|'credits_eur'}`
- decisions: `invoice`, `transaction`, `account`, `openReceivables`/`openCreditNotes`/`openPayables` with id `total`
- guide and hand-over: `openReceivables` (id `total`), `invoice`, `account`

Replace `LineageTarget` in `src/app/Navigation.tsx` with a typed union, for example `{ kind: 'invoice' | 'transaction' | 'account' | 'finding'; id: string } | { kind: 'total'; id: 'openReceivables' | 'openCreditNotes' | 'openPayables' | 'balanceDebits' | 'balanceCredits' }`, update every screen to it, and make the lineage panel handle every kind: a transaction (its match, its source row and load), open credit notes and open payables (the records behind them), the books balance (both sides from the postings, by account), and a finding (the records it names). A target the books don't contain keeps the existing empty state. Tests for each kind.

## 2. Werner's decisions to apply
- **#89 Sign-off never blocks:** on the hand-over screen the sign-off `cta` is always available to a role that can sign off; open Do now and tax questions are listed with a calm warning, not a disabled button. Update its tests.
- **Guide placement per view** (#75): the shell passes `panelPlacement` per view: `floating` for the guide on home and welcome, `side` elsewhere and always for lineage.

## 3. Loose ends
- `tests/app/app.test.tsx`: the 5 failing tests click the old placeholder buttons. Rewrite them against the real screens (e.g. the arrival needs Skip before Continue; decisions now have real options). Keep what they prove: the flow through the steps, resuming, answer and undo with the sidebar count, no undo after sign-off, the tax advisor's read-only record.
- `npm run check`: `src/screens/arrival/ArrivalScreen.tsx:67` is a float-maths hit; fix it (integer cents or a `check-allow` with a real reason if it isn't money).
- `src/domain/index.ts` should export `./guide`; `emittedStringKeys()` (or a sibling) should include the guide's keys, and the key-coverage test in `tests/profile/` must now check every key every screen and the domain emit against both profiles. Add any missing strings to the right area file (English, in the customer document's voice; Werner reviews).
- `InputField` doesn't link its label to its input: fix in `src/components/Input/` with a test.

## Checks
`npm test` and `npm run check` pass. Then run the app's journey test (`tests/app`) once more from a clean storage. Don't start a dev server; don't use git commands that change state.

**Model · effort:** Sonnet · high.

**Report back (under 250 words):** what you changed per item, and anything you couldn't settle.
