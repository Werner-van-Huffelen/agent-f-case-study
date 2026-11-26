# Brief: A1 Data · wave 1 · 26 Nov 2026

**Goal:** a typed adapter that reads `engine-output/` as if it were the product's API, a money module, and the reconciliation tests that prove the numbers are right.

**Features:** F15 in `docs/prd.md`. Done when: `npm test` passes from a clean checkout, and every check below is a test.

**You own:** `src/data/`, `tests/reconciliation/`. **Don't touch:** everything else. In particular `engine-output/` (read only), `docs/`, `package.json` (if you think you need a dependency, say so in your report instead).

**Inputs:** `engine-output/README.md` (the shape of the data), the JSON files, `tsconfig.json`, `vite.config.ts` (Vitest is set up; tests live in `tests/**/*.test.ts`).

**Decided for you**
- **Endpoints.** Mimic an API with async functions, one per resource: `getSummary()`, `getInvoices()`, `getInvoice(id)`, `getBankTransactions()`, `getDecisions()`, `getPartners()`, `getAccounts()`. Export them from `src/data/api.ts`. Import the JSON statically so it works in both Vite and Vitest. Everything else in the app will only ever call these functions, so a real API can replace them later.
- **Types.** Write TypeScript types for every resource in `src/data/types.ts`, from the README and the actual keys. Optional or nullable fields must be typed as such: missing data is a real state in this product (for example a partner with no country).
- **Money.** `src/data/money.ts`: amounts arrive as decimal strings (`"24929183.08"`). Convert to integer cents with a string parser (no `parseFloat`, no `Number()` on the decimal string, no `toFixed`), check `Number.isSafeInteger`, and do all sums in cents. Export at least `toCents(value: string): number`, `sumCents(values: number[]): number` and `formatMoney(cents: number, currency: string, locale: string): string`. Another agent builds an `Amount` component on `formatMoney` with exactly that signature.

**Write these tests first, then the code that makes them pass.** The expected figures come from `summary.json` and from Werner's earlier analysis:
1. Counts: 1,770 invoices, 161 partners, 1,362 bank transactions, 25 accounts, 168 decisions, and decisions per type matching `summary.counts.open_decisions_by_type`.
2. Books balance: total debits equal total credits, €24,929,183.08 each, recomputed from the postings (find out where postings live: invoices, bank transactions or both; say what you found).
3. Totals by currency recomputed from invoices match `summary.totals_by_currency_original` to the cent.
4. Open items, EUR only: receivables €5,216,558.36 and payables €999,978.99, recomputed from the invoices' payment state. Also show, as a test, that receivables are the open invoices (€5,777,498.69 gross) minus open credit notes (€560,940.33).
5. 1,329 bank transactions matched, 33 not.
6. Lineage is complete: every invoice has a source (file, row, load), and every load it refers to exists in `summary.loads`.
7. Money module: parsing, negatives, sums, and formatting in `de-DE` and `en-GB`, including that `toCents("0.1") + toCents("0.2") === toCents("0.3")`.

If a figure doesn't reconcile, don't adjust the test or the data to make it pass. Report the difference and what you think causes it.

**Known traps** (from `docs/agents/framework.md` section 6)
- Float maths on money. The check script rejects `parseFloat` and `toFixed` in `src/data/`.
- Treating history as time order: it's row order.
- `amount_affected` in decisions is `null` for some of the riskiest questions; don't build anything on it.
- The engine output has known quirks (one decision labelled USD with an EUR amount). They are findings, not bugs: don't fix them, report any you find.

**Data rule.** This is real customer data with names, e-mail addresses and IBANs. Never print records with personal fields into your context or your report. To explore, write small scripts that print keys, counts and totals. Test fixtures, if you need any, are made up.

**Model · effort:** Sonnet · high.

**Report back:** what you built, which tests pass, anything that didn't reconcile, anything in the data that surprised you, what you assumed, and what you didn't do. Run `npm test` and `npm run check` yourself before reporting; `npm run check` currently has 8 pre-existing type errors in `src/components/`, which another agent is fixing, so only report errors in your own folders.
