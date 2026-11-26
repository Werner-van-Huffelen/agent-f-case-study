# Brief: Lineage panel (F7) · Sonnet · medium

Read `a5-screens-common.md` first. Folder `src/screens/lineage/` (the shell already renders `LineagePanel` with `target` and `onClose`), strings `lineage.json`.

"Where did this number come from", for any `Amount` that calls `openPanel({ type: 'lineage', target })`.
- `SlideoutPanel` content with `Tabs`: Where from · Postings · Versions · Who decided; a `Breadcrumb` of the path (total → partner → invoice → source row, load).
- Targets: an invoice; the open receivables total (the invoices behind it by partner, the open credit notes left out shown separately, so the sum is visible); an account balance (its postings). Use the domain's lineage functions.
- Versions in row order (not time order), the current one marked by its source.
- Shows "The model saw only the description and the supplier category" where the model decided.
- Label-value rows for details; amounts as `Amount`s (opening deeper lineage); tax advisor sees SKR04 account numbers and debit/credit; nobody below the finance lead sees bank or contact details.
- Tests: the open receivables lineage sums to the summary figure with the credit notes apart; an invoice shows its source row and load; Esc closes and focus returns.
