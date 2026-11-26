# Brief: Hand over and sign off (F10) · Sonnet · medium

Read `a5-screens-common.md` first. Folder `src/screens/handover/`, strings `handover.json`.

- Readiness: what's decided, what's still open and deliberately left open (e.g. unmatched receipts "leave open"), the findings, as a short checklist.
- Invite the tax advisor (read-only; no real e-mail: show who would be invited and what they'll see).
- Sign-off summary: what the engine decided, what the finance lead decided, what's still open and why; the end state is "ready for the first VAT return", not "import done".
- Sign-off is the screen's `cta`, blocked while Do now questions are open (say why and link to them); `actions.signOff` records who signed; after sign-off nothing can change (the store enforces it).
- Roles: only `canSignOff` sees the sign-off; the tax advisor sees the summary read-only.
- Tests: blocked with open Do now questions; signs off and records who; read-only for the tax advisor.
