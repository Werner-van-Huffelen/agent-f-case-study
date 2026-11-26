# Review: wave 2 · 26 Nov 2026 · Opus 5.5 · high

Reviewer agent on A3 Domain and A4 Profile. 194 tests and the checks passed before the review.

**Nothing serious found in:** grouping (168 → 11 holds because of the rules, `amount_affected` never used for order), the rules object really driving the order, money (integer cents, USD kept apart, credit-note signs), findings detected from data, lineage versions in row order, brand values safe from CSS injection, undefined roles restrictive, path traversal blocked in `new-customer`, no customer-specific code in `src/domain`.

| # | Finding | Severity | Fixed by |
|---|---|---|---|
| 1 | The profile's `priorities` doesn't match the domain's `PriorityRules` (`tierOrder` vs `tiers`, `sortWithinTier` a string vs a record, missing `decisionTypes`, `unknownTypeTier`, `defaultSort`, the `other` tier, `malformedVatIdOther`). A naive mapping would sort Tax by money and lose "VAT first". | Must-fix | A4 fix run |
| 2 | No string key A3 emits exists in a profile yet (expected for wave 3), but the keys include the tier, so moving a type to another tier silently needs new copy; `effect.unknownOption` vs `effect.unknown.option` | Should-fix | A3 fix run; key coverage test in wave 3 |
| 3 | The credit-note finding fires only on an exact match of the reported figure | Should-fix | A3 fix run |
| 4 | Lineage drops open credit notes in a foreign currency | Should-fix | A3 fix run |
| 5 | `settle` accepts a payable as target and reports the effect as derived | Should-fix | A3 fix run |
| 6 | `book_other` reads an account number from free text | Should-fix | A3 fix run |
| 7 | A classification move is reported as fully derived on the assumption VAT doesn't change | Should-fix | A3 fix run |
| 8 | `missing_country` groups by type and names only the first partner; `isPartnerType`/`taxRiskOf` hard-code type names, bypassing the rules | Should-fix | A3 fix run |
| 9 | The locale isn't validated; `de_DE` would crash every `Amount` | Should-fix | A4 fix run |
| 10 | `t()` resolves inherited object members (`{constructor}`); unfilled placeholders reach the screen silently | Should-fix | A4 fix run |
| 11 | Tests that can't fail (a missing-keys test, a lineage sum by definition); no test that a second profile changes the order | Should-fix | A3 and A4 fix runs |
| 12 | `new-customer` can race and overwrite (`{flag:'wx'}`); the template's placeholder name shows as is; `theme.css` is skipped by the colour check by name only | Minor | A4 fix run; lead for the check |

**Outcome, 26 Nov:** all findings fixed by the A3 and A4 fix runs; the key-coverage test in finding 2 and 11 exists now but checks nothing until wave 3 adds `t()` calls. The lead closed the gap between the two runs (C13).
