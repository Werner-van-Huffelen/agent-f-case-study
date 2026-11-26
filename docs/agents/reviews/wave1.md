# Review: wave 1 · 26 Nov 2026 · Opus 5.5 · high

Reviewer agent on the wave 1 changes (data adapter, reconciliation tests, new components, gallery, check script). Its findings, and what happened to each.

| # | Finding | Severity | Fixed by |
|---|---|---|---|
| 1 | A clickable `Amount` with a `label` hides its value and its provisional/unknown state from screen readers (`aria-label` replaces the content); a test locked it in | Must-fix | Components fix run |
| 2 | One Esc closes every open dialog (each adds its own document listener); focus then returns to an unmounted element | Must-fix | Components fix run |
| 3 | Esc cancels a Modal while it's confirming (backdrop and Cancel are blocked, Esc isn't) | Must-fix | Components fix run |
| 4 | `Amount` `align` has no effect (`inline-block`) | Should-fix | Components fix run |
| 5 | An unknown `Amount` without `stateLabel` is silent; an invalid currency crashes the screen | Should-fix | Components fix run |
| 6 | Command palette `meta` is a pre-formatted string, bypassing `Amount` | Should-fix | Components fix run |
| 7 | Tests that pass for the wrong reason (payables split-and-resum; "all open minus credit notes" true by construction; net position 4,655,618.03 not pinned; no per-invoice postings = gross test; Amount Enter test only fires a click) | Should-fix | Data fix run, components fix run |
| 8 | The check script misses a lot: no ESLint although `CLAUDE.md` promises lint; float rule only catches `parseFloat`/`toFixed` in two folders; inline styles only in `src/screens`; colour rule skips `.tsx` and some CSS; 13 `--ds-c-<hex>` leftovers in new components won't follow a profile accent | Should-fix | Lead |
| 9 | The gallery ships in production builds, uses `gallery__` classes, and shows real customer totals and a real invoice id | Should-fix | Components fix run |
| 10 | Tab `aria-controls` point at panels nobody renders; no focusable tab if `value` matches none; Tooltip overwrites the child's `aria-describedby`, and `Amount` ignores it | Should-fix | Components fix run |
| 11 | The API hands out shared mutable arrays; the whole engine output, IBANs and e-mails included, is in the client bundle whatever the role, so role masking (F12) can't remove it | Should-fix | Data fix run (copies); bundle point logged as a known limitation |

**Nothing serious found in:** money maths (BigInt and strings, range guards, the exactness test does catch a float path), personal data in test output and the gallery, customer names in `src/` beyond finding 9, the small type-error fixes.
