# Brief: A6 Guide (F9) · Sonnet · high

Read `a5-screens-common.md` first. Folders `src/screens/guide/` (the shell renders `GuidePanel` with `onClose`) and a new `src/domain/guide/` you own for the script; strings `guide.json`.

The scripted guide, decision #11: one interface `nextTurn(state) → { message, options }`, so a model can replace the script later.
- `src/domain/guide/`: a pure function from the app state (step reached, decisions taken, groups and findings) to the next message (string key + params) and options (each an action: go to a view or group, decide with an option id, open a lineage target, "why?"). No free-text answers to decisions; free text only asks "why?", answered from `why_suggested`, the urgency reasons and the evidence.
- It walks the onboarding: arrival → what happened → the groups in order (Do now first) → open a number → hand over. Every number is an `Amount` (opens lineage), never typed text.
- Panel (`GuidePanel`): the guide's name, a trust line under the header ("Answers only from your books. It suggests; only you decide."), context cards for the current state, the conversation, and the `AskBox` with suggested questions as chips ("Why is VAT first?", "What changed after my last answer?").
- Answers in the guide go through the same store actions as the screens, so they show up on both.
- Tests: the script walks from arrival to sign-off on the real data; a decision made in the guide appears in the store; "why?" answers from the data; no number in the guide is plain text.
