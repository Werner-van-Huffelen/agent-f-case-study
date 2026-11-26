# Brief: A5 Content and hierarchy pass · wave 3b · 26 Nov 2026

**Why:** Werner: "the amount of text is way too much, I don't know where to look and what to read, the hierarchy is missing." Measured: the home screen has 485 words and 14 headings; every To review row has two lines of grey meta text; the guide repeats the screen's figures. Read the new rules in `CLAUDE.md` ("Less text, clear hierarchy") first; they are decided.

**You may touch** every screen folder, the guide, the string files and the screens' CSS. Don't change the domain, the data, the store or the components' APIs (styling inside the screens is fine). Keep behaviour and tests green; update tests that assert on copy.

## Per screen
- **Home (finance lead):** top: one "next step" block: title (e.g. "2 questions need you first"), one line, the coral cta. Below: the figure cards in one row, short labels only. "Found while checking": one line per finding (title + amount), the explanation behind "Show details". The quick check becomes one compact card ("Is this you? Nordlicht Werkzeuge GmbH · SKR04 · EUR · from 1 Oct") with "Looks right" and "Change", the rest expands on Change. Hand-over appears only as the cta once nothing is Do now. Target: under 150 words visible without expanding.
- **To review:** a row is the group title and one meta line at most (the urgency label as a badge; the reason only as the badge's tooltip or in the detail). Drop "Changes what is owed · Money at risk" lines from rows. The intro line under the title ≤ 15 words.
- **Group detail:** the question as the title, one line why, the options, then evidence and effect behind disclosures ("Show the 37 invoices", "What changes in the books"). The confirm button stays visible.
- **Arrival:** one line per load; details on demand.
- **Hand-over:** a short checklist; explanations on demand.
- **Guide:** no figure cards that repeat the screen; at most one short context line; each message at most two sentences; it says the next step and offers it as a button. Fix the bug where a param shows as "{partner}" (fill it, or don't emit text with unfilled params; a test for it).

## Hierarchy
Page title (the screen's job), section titles, body: three levels at most in view, with the spacing between sections larger than within them. Muted grey only for secondary detail.

**Checks:** tests still pass and assert the word budgets where practical (e.g. home's visible text under 150 words; no rendered `{` placeholders on any screen). `npm test` and `npm run check` pass. Don't start a dev server; no state-changing git.

**Model · effort:** Sonnet · high.

**Report back (under 200 words):** per screen, the word count before and after, and what moved behind disclosure.
