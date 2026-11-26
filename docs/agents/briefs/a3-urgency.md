# Brief: A3 Urgency · wave 2 follow-up · 26 Nov 2026

**Goal:** every one of the 168 questions gets an explainable urgency score and a label (Do now, Next, Can wait), with dependencies as a hard rule. Groups stay by tier.

**Feature:** F4 in `docs/prd.md` (section "Urgency"). Decided by Werner (decision log #65); build it as specified.

**You own:** `src/domain/`, `tests/domain/`, and for the profile only: adding `urgency` to the known `priorities` settings, its merge in `resolvePriorityRules` and its validation (`src/profile/priorities.ts`, `src/profile/validate.ts`, `tests/profile/`). **Don't touch** `src/data/`, `src/components/`, `customers/`, `docs/`, `package.json`.

## The model

**Score = consequence (0–40) + money at risk (0–30) + unblocks others (0–15) + quick to check (0–15)**, rounded to whole points. All numbers below live in a new `urgency` section of `PriorityRules` (defaults in `DEFAULT_PRIORITY_RULES`), so a profile can change them.

1. **Consequence points per kind** (the group kind, as A3 already computes it):
   zero-rated sale without a valid VAT id 40 · missing country 32 · overpayment, unmatched receipt, unexplained refund 28 · malformed domestic VAT id 20 · malformed VAT id, other 20 · uncertain classification 20 · possible duplicate partner 12 · rounding difference 4 · unknown types 20.
2. **Money at risk**, per question, in base-currency cents, then `30 × min(1, log10(1 + euros) / log10(1 + 100000))`:
   - zero-rated without a valid VAT id: the VAT that would be due on its zero-rated invoices: their net × the standard VAT rate found in the data (derive the rate from the partner's or the books' VAT-charged invoices; don't hard-code 19 %);
   - missing country: the VAT booked on that partner's invoices;
   - malformed domestic VAT id: 0 (VAT is correctly charged);
   - classification: the invoice's net amount;
   - payments: the transaction's or invoice's open or excess amount;
   - duplicate partner, rounding: as computed today (rounding is cents).
   Amounts in another currency count only if a base-currency amount exists in the data; otherwise they get 0 money points and a reason key saying so. Never mix currencies.
3. **Unblocks others:** `15 × min(1, n / 10)`, where `n` is the number of other open questions this one blocks.
4. **Quick to check:** effort minutes per question type (defaults: malformed VAT id 5, missing country 3, unmatched receipt 3, unexplained refund 2, uncertain classification 2, duplicate partner 1, overpayment 1, rounding 0.25). If the group can be answered once for all (`canApplyToAll`), divide by the group size. Points: `15 × (1 − min(effort, 5) / 5)`.

**Dependencies, a hard rule.** A question about a partner's master data (missing country, malformed VAT id, possible duplicate partner) blocks every other open question that references that partner or one of its invoices or transactions, through `references`. A blocked question records `blockedBy` (ids) and can never rank above any of its blockers, whatever its score: after scoring, raise each blocker's sort position (not its score) above its dependents.

**Labels:** Do now ≥ 60, Next 35–59, Can wait < 35 (thresholds in the rules). Also a `quick` flag when the group can be answered once for all and has more than one question.

**Reasons:** each question carries its factor breakdown and its top two reasons as string keys with params (e.g. `urgency.reason.vatReturn`, `urgency.reason.moneyAtRisk {amount}`, `urgency.reason.unblocks {count}`, `urgency.reason.quick`, `urgency.reason.waitingOn {ids}`). Add the keys to `emittedStringKeys()`.

**Order:** tiers keep their order from the rules; change the default tier order to `tax, payments, bookings, other, housekeeping, safe` (Werner: payments change what is owed, so they come before bookings, as the customer document promises). Within a tier, groups sort by their highest question score, then by the existing keys; within a group, questions by score. A group's label is that of its most urgent question.

**API:** export `scoreQuestions(books, rules)` returning one entry per decision `{ decisionId, groupId, tier, kind, score, label, quick, factors: { consequence, moneyAtRisk, unblocks, quick }, moneyAtRisk: { cents, currency } | null, blockedBy, blocks, reasons }`, and have `groupDecisions` add `label`, `topScore` and the scored questions to each group.

## Checks (tests first)
- every one of the 168 questions has a score between 0 and 100 and a label;
- the first group is still a tax group; payments now come before bookings;
- the zero-rated question's money at risk is the VAT on its zero-rated invoices, not the partner's invoice volume;
- no blocked question sorts above its blocker, on the real data and on a fixture;
- changing a weight in the rules changes the scores; a profile's `urgency` section is merged per key and validated;
- no float drift: money stays in cents; points may be fractions before rounding.

**Data rule:** real customer data; explore only with scripts that print counts, keys and ids.

**Model · effort:** Sonnet · high.

**Report back (under 300 words):** what you built; the label counts (how many Do now, Next, Can wait); per group its label and score range; how many dependencies you found and between which kinds; anything in the data that made a rule impossible.
