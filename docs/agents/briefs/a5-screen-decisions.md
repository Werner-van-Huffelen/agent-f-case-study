# Brief: To review / Decisions screen (F4) · Sonnet · high

Read `a5-screens-common.md` first. Folder `src/screens/decisions/`, strings `decisions.json`, `urgency.json`, `effects.json`.

The inbox: the 168 questions in their 11 groups, by tier and urgency, plus a decision record for roles that can't decide (decision #85).
- List: groups as Done / Up next / Coming up (`StepList`), each with its urgency label (Do now, Next, Can wait), its top two reasons (from the domain's reason keys) and a "quick" tag; dependencies shown ("Waiting on: …").
- Group detail (`?groupId`): the question in plain language, why it's where it is, the evidence (invoices, transactions, partner, source rows, every amount an `Amount`), the options as a `RadioGroup` (icon-card), and the suggestion.
  - Classification groups with no single suggestion: show how often each account was suggested and ask for one account for the whole group; single invoices can still be changed (decision #68).
  - "Applies to N invoices" with the list.
- Effect before confirming: `decisionEffect` for the chosen option, before and after on the books; where the effect can't be derived, say so plainly (the `effect.unknown.*` keys).
- Confirm: one answer for all matching questions, through a `Modal` for batches; `actions.decide`; undo until sign-off (`actions.undo`). After confirming, the next group opens.
- For a role without `canDecide` (the tax advisor): the same screen as a read-only "Decision record": what was decided, by whom, when, which option, the effect; open questions shown as "open with the finance lead". No decide controls.
- Tests: 11 groups in the domain's order; the classification spread; effect shown before confirming; batch confirm and undo; the tax advisor sees the record and no controls.
