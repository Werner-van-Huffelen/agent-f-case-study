# Brief: A3 Domain · wave 2 · 26 Nov 2026

**Goal:** the product's core logic, with no UI: turn the 168 questions into ordered groups, find what the engine didn't ask, and build the path from any figure back to its source.

**Features:** F4 (grouping, order, effect), F5 (found while checking), F7 (lineage) in `docs/prd.md`. Done when: every rule below is a tested function in `src/domain/`, and `npm test` and `npm run check` pass.

**You own:** `src/domain/` and `tests/domain/`. **Don't touch:** `src/data/` (use its API and money module; if you need a change there, say so), `src/components/`, `customers/`, `src/profile/` (another agent builds the profile at the same time), `docs/`, `package.json`.

**Inputs:** `src/data/api.ts`, `src/data/types.ts`, `src/data/money.ts`. Read `tests/reconciliation/` to see what is already proven about the data.

## Decided for you (Werner's rules: implement them, don't redesign them)

**1. Grouping: 168 questions become 11 groups**, by root cause:

| Tier | Group | From decision type | Count |
|---|---|---|---|
| Tax | One group per partner with a malformed VAT id | `malformed_vat_id` | 2 groups |
| Tax | Missing country | `missing_country` | 1 group |
| Bookings | One group per invoice description | `uncertain_classification` | 3 groups (89 questions) |
| Payments | Overpayments | `overpayment` | 1 group (18) |
| Payments | Receipts with no matching invoice | `unmatched_receipt` | 1 group (25) |
| Payments | Refunds with no credit note | `unexplained_refund` | 1 group (8) |
| Housekeeping | Possible duplicate partner | `possible_duplicate_partner` | 1 group |
| Safe to accept | Rounding differences | `rounding_difference` | 1 group (24) |

Unknown decision types must not break anything: they go into a generic group per type, in a tier after Payments and before Housekeeping.

**2. Order: by consequence, never by the engine's `amount_affected`** (it is `null` for the riskiest questions). Tiers in this order: Tax, Bookings, Payments, Housekeeping, Safe to accept. Within Tax, by kind of tax risk: first a zero-rated supply to a partner without a valid VAT id, then a missing country, then a malformed VAT id on a domestic partner. Within the other tiers, by money at stake, computed by you from the linked invoices or transactions, largest first.

**The order must be data, not code.** Export the default rules as an object (tiers, the order of tax risk kinds, the sort within a tier) and make the grouping function take the rules as a parameter. A customer profile will pass its own rules later; the profile agent puts the same shape in the profile, so document the type clearly in `src/domain/priority.ts`.

**3. Each group carries**, for the screens: an id, tier, decision ids, count, money at stake (cents, currency, or `null` with a reason when there is none), the suggested option if all its decisions share one, whether one answer can apply to all its decisions, and **string keys, not text** for its title and "why it's here" (e.g. `group.tax.zeroRatedNoVatId.title` with params such as the partner id). The copy is written later into the profile; no visible English in `src/domain/`.

**4. Effect before confirming (F4).** For a decision and one of its options, compute the effect on the books: which invoices or transactions change, and the before and after of the affected totals (open receivables, VAT, the account balances involved). Find out what the decision options in the data actually allow; if an option's effect can't be derived from the data, return that explicitly instead of guessing, and report which.

**5. Found while checking (F5).** Detected from the data by code, never hard-coded ids:
- overpaid invoices with no overpayment decision (expected: 4, caused by a downward correction after payment);
- bank transactions dated after the load that brought them finished (expected: 17);
- decisions about invoices in another currency whose amount is labelled in the base currency (expected: D0109, D0123, D0143);
- open receivables that leave out open credit notes (expected: 560,940.33 left out).
Each finding carries string keys, the ids involved and the amounts, like a group.

**6. Lineage (F7).** Functions that return the path from a figure to its source, as data the lineage panel can render:
- for an invoice: its bookings (postings with accounts), its source (file, row, load), its versions (history, **in row order, not time order**), who decided it (rule, model, person) and the confidence;
- for the open receivables total: the invoices behind it grouped by partner, and the credit notes left out, so the sum is visible;
- for an account balance: the postings behind it.

## Known traps (framework section 6)
- Ordering by `amount_affected`. Test that the first group is a tax group.
- Float maths: use the money module; `npm run check` scans `src/domain/`.
- History is row order.
- Inventing values: a missing country is `null`, never a guess.
- Trusting the engine: findings come from your own checks.

**Data rule.** Real customer data. Explore with scripts that print counts, keys and ids, never names, e-mails or IBANs. Tests assert on ids and amounts, not on names.

**Checks (write first):** 168 questions become exactly 11 groups with the counts above; tiers in order; the first group is the zero-rated VAT-id group; changing the rules object changes the order; an unknown decision type lands in a generic group; each finding is detected with the expected count; lineage of open receivables sums to the summary figure, with the credit notes shown separately; every group and finding uses string keys only.

**Model · effort:** Opus · high.

**Report back** (under 400 words): what you built, test results, anything in the data that contradicts these rules (don't bend the rules or the tests; report it), which option effects can't be derived, and what you assumed.
