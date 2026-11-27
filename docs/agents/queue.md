# Work queue

Tickets to work through in order, starting with the next message after the usage limit resets ("work through the queue"). Each ticket gets the usual checks (tests, `npm run check`, a look in the browser), a commit, a push and a decision-log entry. A ticket marked **Ask first** stops for Werner before it changes anything.

Format: `- [ ] Q<n> · title` with the details indented under it. Done tickets get `[x]` and the commit.

## Already queued (from the session)

- [x] Q1 · Finish and check the content and hierarchy pass (done 27 Nov)
  - **Clear, natural sentences (Werner, 27 Nov):** keep the standard finance terms (receivables, payables, credit note, VAT id); fix the phrasing instead. Rewrite every string per "Clear, natural sentences" in `CLAUDE.md` (Werner's three examples are there with their rewrites): full ordinary sentences, what to know or do first, then why; no telegraphic fragments or semicolon riddles. Read each one aloud. Werner reviews the result.
  - **Tighter targets (Werner, 27 Nov: "still a lot of text"):** at most about 80 visible words per screen before expanding (measured 27 Nov: home 131, To review 160, arrival 170, hand-over 553), intro lines at most 10 words, list rows title plus badge only, one-sentence paragraphs, labels as short phrases. Hand-over first: it's the worst. The budgets are in `CLAUDE.md`; update `a5-content-pass.md` to match before resuming.
  - The pass stopped halfway on 26 Nov (usage limit). Its partial edits are uncommitted in `src/screens/` and `customers/*/strings/`. Resume the same agent (SendMessage) so it continues from where it stopped; if that isn't possible, start a new run on the same brief from the current files. Then click through home, To review, a group, arrival, hand-over and the guide for the finance lead, the tax advisor and the managing director. Commit.
- [x] Q2 · Opus reviewer on wave 3
  - Review the screens, the integration and the content pass (the diff since the wave 2 fixes, commit `69adddc`). Fix must-fixes with a Sonnet run; save the review in `docs/agents/reviews/wave3.md`.
- [x] Q3 · End-to-end journey test (Playwright) (done 27 Nov)
  - Add Playwright as a dev dependency, one test from sign-in to sign-off for the finance lead, and `npm run test:e2e`. **Ask first** if a browser download is needed.

## Werner's tickets

<!-- Add tickets below, Q4 onwards. -->

- [x] Q4 · Step 1 becomes "Your books are in", ending in a summary (after Q1, which touches the same screen)
  - Rename step 1 from "Watch your books arrive" to **"Your books are in"** everywhere: onboarding step title, sidebar "Getting started" text, breadcrumb, guide, both profiles' strings, the PRD (F1) and the customer document where it names the step.
  - After the replay of the loads, an **overview** of what came over, all figures from the data (none typed into code), each opening its lineage or list:
    - **Records by kind:** 1,280 sales invoices, 40 credit notes, 450 supplier invoices; 101 customers, 60 suppliers; 1,362 bank transactions (1,329 matched); 25 accounts.
    - **What happened on the way:** 1,877 rows read, 72 duplicates removed, 17 invoices corrected by a later export, 0 rows rejected; the failed load and its retry.
    - **Open topics by urgency:** Do now, Next, Can wait (counts from the urgency labels, today 2 / 140 / 26), with the tiers behind them, and "found while checking" (4). The Do now count leads, with the screen's one coral button to start on them.
  - Follow the "Less text, clear hierarchy" rules in `CLAUDE.md`: figures first, labels short, explanations on demand. Figure cards for the totals, a compact table or list for the kinds.
  - Roles: the tax advisor sees the full counts (and file names); the managing director doesn't come to this step.
  - Tests: every figure matches the data; the urgency counts match `scoreQuestions`; the old name appears nowhere.

- [x] Q5 · More colour: signal colours that point at what's important (after Q1 and Q4)
  - Colour carries meaning, never decoration, and always comes with a word (badge text), so it isn't the only signal. Badge text at least 4.5:1 on its tint. Coral stays reserved for the one CTA per screen.
  - **Proposed mapping (Werner to adjust when he sees it):**
    - Urgency: **Do now** red (error tint) · **Next** amber (warning tint) · **Can wait** grey (neutral) · **Done** green (success tint) · **Quick** blue (info tint).
    - Findings ("found while checking"): amber, with a warning icon.
    - Loads: succeeded green, failed red (stays visible), running blue.
    - Checks: books balance green with a check; a figure that depends on an open question amber ("provisional").
    - Decision record (tax advisor): decided green, open grey.
    - Sidebar: the "To review" badge red while anything is Do now, amber for Next only, grey when nothing is urgent.
  - Use the existing `Badge` colours (error, warning, success, info, gray) and `Alert` variants; add no new colours to the palette. Check every combination for contrast and list it in the gallery.
  - Apply on: To review (list and group detail), home (next step, findings, figure cards), the arrival overview, the hand-over checklist, the guide's context line, the sidebar.
  - Tests: each urgency label renders its colour class; no colour without text.

- [x] Q6 · Collapsible sidebar (done 27 Nov, merge dd7c2a0); it collapses itself when the guide opens below 1920px
  - A collapse button at the top of the sidebar (and a keyboard shortcut, e.g. ⌘\\). Collapsed: an icon-only rail (about 64px) with the logo mark, the nav icons with their counts as small dots or badges, tooltips with the labels, and the role avatar at the bottom; expanding brings back labels and sections.
  - When "Ask your guide" opens and the window is narrower than 1920px, the sidebar collapses on its own; when the guide closes, it returns to how the customer had it. A manual choice wins: if the customer expanded it while the guide is open, it stays expanded. Remember the choice per customer, like the rest of the app state.
  - Smooth width transition, off under `prefers-reduced-motion`. The collapsed rail stays keyboard-operable (each icon a labelled button, focus visible).
  - Touches `AppShell`, `SidebarNavigation` (a `collapsed` mode), `src/app/Shell.tsx` and the store. Gallery: the collapsed shell as a fifth template.
  - Tests: collapse and expand; auto-collapse at 1919px with the guide open and not at 1920px; the manual choice wins; reload keeps it.
- Design tickets (Q1, Q4–Q11) use the newly installed `interface-design` skill: one focal point per view, weight and colour before size for hierarchy, one accent, quiet borders, every state designed; run its `design-review` command on the result before committing.
- General direction for Q1, Q4, Q5 and Q6 (Werner, 27 Nov): **make it look clean**: generous whitespace, fewer borders and boxes, aligned edges, one accent per area, nothing that doesn't help the task.

- [x] Q7 · Answer in the guide: type the VAT id, or send the customer an e-mail (after Q1)
  - On a group detail that needs typed input or contact with the customer (malformed VAT id, missing country; the pattern should work for any decision type whose option needs a value), the guide's composer opens as an overlay over the content (`floating`), focused, with the question as its prompt.
  - **The effect must be visible before confirming (PRD F4):** the content pass moved it behind a disclosure. Once an answer is picked, show a one-line effect summary above Confirm (e.g. "Moves €412,312.13 from 6837 to 6300. Your VAT doesn't change."), with the details still behind "What changes in the books".
  - **Bug to fix first (Werner, 27 Nov):** today, choosing "Enter the correct VAT id" and confirming records the decision without any VAT id: there's nowhere to type it. An option that needs a value must not be confirmable until a value is entered and passes the format check; the stored decision carries the value, and the decision record shows it.
  - **Explain the flag on the page** (Werner didn't understand where "DE12345" came from or why it's wrong): one line generated from the country's format rule ("DE12345 has 5 digits. German VAT ids have 9."), where it came from behind "Show details" ("From your old system: partners.csv, row 44, load-01"), and for a domestic partner why it can wait ("VAT was charged normally, so nothing changes for your VAT return").
  - **Enter the VAT id:** the finance lead types it in the composer. A format check from the data's country (e.g. DE + 9 digits; EU formats per country); say plainly that the validity can't be checked online here (no VIES call: nothing leaves the machine). Show the effect, confirm, and store the decision **with the entered value** (extend the store's `decide` with an optional value; undo keeps working).
  - **Ask the customer:** shows an editable e-mail draft in the overlay: to (the partner's e-mail, visible because the finance lead may see contact details), subject, and a short body from a template in the profile's strings (the company, what's missing, which invoices, a reply-by date). "Send" is **simulated** (Werner, 27 Nov): nothing is sent; the app shows "Sent to … on …", stores the draft with the decision, and the question becomes "Asked the customer · waiting for a reply" (its own state in To review, with the date; it can be answered later when the reply comes). Say in the design rationale that sending is simulated.
  - **Fixes on this page:**
    - Bank and contact details (IBAN, e-mail, contact person) masked by default and shown on request, per F12, even for the finance lead.
    - The engine's question text "Zero-rated EU invoices need a valid one" shows only for zero-rated cases; a domestic partner gets its own line.
    - The page itself follows the text budgets (title, badge, one line, the two answers; evidence behind "Show details").
  - Tests: typing a valid id stores it with the value; an invalid format is explained; the draft is editable and "Send" marks the question as waiting without any network request; masking by default; the domestic copy.

- [x] Q8 · No top bar: each page has its own header, as in Werner's reference (with Q6)
  - Reference: `~/Documents/Case study/Inspiration/reference-page-header-layout.webp` (an "Account Map" screen). Take its layout, not its colours or content.
  - **Remove the shell's top bar.** The content area becomes one card on the canvas, like the sidebar.
  - **Page header inside the card:** on the left, the page title (the screen's job) with one muted line under it; on the right, search (the ⌘K command palette, as a search field), and the page's actions: "Ask your guide", and where a screen has one, its primary action. A thin divider under the header, then the content.
  - **The breadcrumb goes.** Where a screen has a level below it (a group on To review, an invoice), a small "← All groups"-style back link sits above the title, as the group detail already does.
  - **Sidebar edge:** a small collapse chevron on the sidebar's edge (the reference's "<"), which is the collapse button of Q6.
  - Keep from earlier decisions: the role switcher stays at the bottom of the sidebar (#79), the logo at the top (#78), one coral CTA per screen, the text budgets.
  - Tables follow the reference: quiet column headers, generous row height, amounts right-aligned, row actions behind "…", pagination with "Show per page" at the bottom.
  - Leave out from the reference: the promotional card, the purple, the dark-mode toggle (not in scope).
  - Tests: no `banner` landmark in the shell; each screen renders its title, subtitle and actions in its own header; the command palette opens from the header's search.

- [x] Q9 · To review: a focus card plus the priority list (concept A + C's focus card, Werner 27 Nov) (after Q1, with Q5 and Q8)
  - **Focus card on top:** what to do now in one card: e.g. "2 tax questions need you first", one line with what depends on them (the VAT at risk, summed from the urgency model) and the estimated minutes, and the screen's one coral button ("Start with VAT"). When nothing is Do now, it names the next thing; when everything is answered, it leads to hand-over.
  - **Below: one list in the exact order of the urgency score**, in sections Do now / Next / Can wait (Q5 colours), and a collapsed Done section. Every row: the **category** (Tax, Payments, Bookings, Housekeeping, Safe to accept) as a tag, the group title, the money at risk (or "no tax at stake" / "master data"), a small score bar, and a "Quick" tag where one answer covers the group. Dependencies as "Waits on …" under the row. One line per row, per the text budgets.
  - Rows must not clip when the guide panel is open (today the badges are cut off on the right): wrap or truncate the title, never the badge.
  - Clicking a row opens the group page; the order and sections come from `useAppData().groups`, never re-sorted in the screen.
  - For the tax advisor (Decision record) the same list shows what was decided, by whom and when, with the open ones as "open with the finance lead".
  - Tests: rows in score order; every row has its category and urgency; the focus card names the Do now items and their sum; the tax advisor sees no controls.

- [x] Q10 · A smarter guide: it suggests answers, with their source (after Q7)
  - For each question, the guide puts its best **suggestion from the data** first, with one line on where it comes from, and offers it as a one-tap answer (still shown with its effect before confirming):
    - VAT id or country: the same partner elsewhere in the data (e.g. the duplicate record K00161/K00004), the partner's invoices (country), earlier versions of the record.
    - Unmatched payments: the open invoices with the same amount and a nearby date, ranked by fit.
    - Unexplained refunds: the credit notes with the same amount for the same customer.
    - Classification: "The engine chose 6837 for 33 of 37: use 6837 for all?"
    - Where nothing in the data helps, it says so in one line and offers the manual answer (and, for a VAT id, "Ask the customer" from Q7).
  - Suggestions are computed by domain functions (new, tested), never by the guide inventing values. Every suggestion carries its evidence (record ids), so its source can be opened in the lineage panel.
  - **Outside lookups are designed, not run** (Werner, 27 Nov): for a VAT id the guide also offers "Look up on the company's website or in the EU VIES register", explained as needing a connected service and the customer's OK; it doesn't run in the prototype, because customer data mustn't leave the machine. The design rationale says so.
  - Tests: each suggestion comes with its evidence; a suggestion accepted in the guide is stored like any decision; nothing is fetched from the network.

- [x] Q11 · Shell and page style after Werner's second reference (do together with Q8)
  - Reference: `~/Documents/Case study/Inspiration/reference-employee-table-layout.webp` (an "Employee" list screen). Take its structure and calm, not its brand or content.
  - **Sidebar:** no border and no card: it sits directly on the light sand canvas (`--ds-canvas`). Logo with the collapse icon beside it (Q6), nav with grouped sections and small indented children, the role switcher at the bottom (#79).
  - **Content area: a white card with a hairline border and rounded corners** (Werner, 27 Nov). This overrides #62 (no full white) for the content card only: the card is `#ffffff`; panels and fields inside it keep their tokens. Add a `--ds-content` token for it in the theme so it isn't a hard-coded colour.
  - **Page header in the card** (as in Q8): title on the left; on the right icon buttons (the guide) and the page's actions (outline secondary, filled primary or the coral CTA). Under it, where a screen has views, a segmented control (e.g. To review: "By urgency" / "By category"; Books: "Invoices" / "Credit notes") on the left and search, filter and sort on the right.
  - **Figure cards** like the reference's: a small icon tile, the number large with a change beside it where there is one, the label under it. Our figures open their lineage.
  - **Tables** like the reference's: a quiet header row with sort icons, two-line first column (title and a muted second line), status pills in signal colours (Q5), a "⋮" row action, and the footer with "10 records" on the left, pages in the middle and "1–10 of N" on the right.
  - Spacing: generous padding inside the card, aligned left edges between header, filters, cards and table.
  - Tests: the sidebar has no border; the content card renders on the white token; pages render their header and controls.

- [x] Q12 · Three bugs found by the end-to-end test (done 27 Nov, dfc172a; Escape on the lineage now also closes the guide)
  - **Escape in the lineage panel opens the guide** instead of closing the panel and returning focus to the amount that opened it.
  - **Sign-off shows "Finance lead (Finance lead)"**: the role name twice. Show the role once (there are no person names in the engine's users).
  - **The native radio sits on top of its card and blocks clicks** on the decision options: the whole card must be clickable and the radio stay operable by keyboard and screen reader.
  - Tests for each, and update `tests/e2e/journey.spec.ts` to use Escape and to click the option card once fixed.

- [~] Q13 (replaced by Q15, #115) · Rework the guide side panel: variations first, Werner picks (after the rest of the queue, including Q10)
  - **Ask first:** design three to four genuinely different variations of the guide panel and show them to Werner before building one (inline mockups with the real data, like the To review concepts; use the `prototype` skill if a live picker in the app is better). Build only the variation he picks.
  - Directions to explore (each must keep the guide's rules: suggestions with their source, decisions through buttons with the effect shown, nothing invented, the screen and the guide never repeating each other):
    - **A conversation** like a chat assistant: messages with answer buttons, the composer at the bottom.
    - **A task card:** one question at a time as a focused card (the question, the suggested answer with its source, Confirm / Other answer / Skip), the history collapsed above.
    - **A checklist companion:** the onboarding steps and open groups as a short checklist with the guide's note on the current one.
    - **An inline assistant:** no permanent panel; the guide appears next to the thing it's about (a group, a figure) and as a composer at the bottom of the page.
  - Consider for each: how it looks next to the white content card (#109), on narrow screens with the sidebar collapsed (Q6), for the tax advisor (read-only), and with the composer for typed answers and the customer e-mail (Q7).

- [x] Q14 · Answered questions you can read (Werner, 27 Nov: "I still don't understand what happened here") (with Q9, same agent)
  - **What's wrong:** in a one-by-one group (e.g. the 25 payments that match no invoice), every answer shows as its own large card: "1 answered", "Finance lead chose “Assign to an invoice” on 27.11.2026, 01:26", Undo. The card never says which payment it was, or which invoice it went to, so three identical cards tell you nothing. Below them, "Applies to 25 payments" contradicts answering one by one.
  - **Fix:** one compact "Answered" list, a progress line on top ("3 of 25 answered"). Each row names its subject and the result in one line, e.g. "€1.240,00 · 14.03.2026 → Invoice RE-2026-0412", with a small Undo text button and the who/when on hover or in the expanded row. Rows of a batch answer (one decision for many) stay one row: "12 payments → Create a customer". "What it changed in your books" moves into the expanded row.
  - The open question shows its own payment first (amount, date, reference, masked counterpart), so you know what you're answering before the options. In one-by-one groups, "Applies to 25 payments" becomes the list of open payments, with the current one marked.
  - Same treatment for the tax advisor's read-only record.

- [x] Q15 · The review as one conversation, built with A2UI (Werner 27 Nov, #116: concept 1 with concept 3's briefing)
  - A scripted agent (no model) leads the review in a thread and composes each turn from a custom A2UI v1.0 catalog of our own components. Every button is an A2UI action that goes back to the agent, which calls the app's actions (decide, undo, askCustomer).
  - Opens with the briefing: Do now / Next / Can wait with counts, money at risk and a time estimate, the first step's button, and one-go offers for groups whose questions share the same suggested answer.
  - Then one question at a time as a card: subject (payment, invoice, partner), the suggestion with its source row, what it changes in the books, answer buttons, record picker or composer where needed. Typed questions answered from a fixed set (why first, why this suggestion, show the source, what changes, skip).
  - Answered items stay readable in the thread with Undo (Q14). After the last question the agent leads to the hand-over.
  - No guide panel on the review pages. The tax advisor keeps the read-only record.


## Rest of wave 3 (Werner 27 Nov: "continue the queue from wave 3" after Q15)

- [x] Q16 · Books screens (F6): Invoices, Bank, Accounts, Customers, Suppliers, VAT replace the placeholders (started early with Q15, #117)
  - Tables with filters, a count and a total; every amount an `Amount` that opens lineage; "no payment found yet", never "overdue"; totals per view match `summary.json` (tests).
  - Masking (F12) and role lenses (F11): no bank or contact details for the tax advisor; the managing director sees totals.
  - States (F14): loading, empty, provisional, failed.
  - Invoices is step 4's screen: the open receivables open down to their rows. The arrival overview's counts and the home figure cards link here.
  - Owns `src/screens/{books,bank,accounts,customers,suppliers,vat}/`; runs in parallel with Q17.
- [x] Q17 · Ask for your own view (F18, the A7 Views agent) (after Q15, with Q16)
  - A deterministic parser from sentence to filter object (EN and DE, profile words), at least 20 phrasings tested; filters shown and editable; unknown words named, never dropped; a name that fits two partners asks which one.
  - The result is a table with count and total (Amounts), matching a recompute; saved views under "My views" in the sidebar, surviving a reload; permissions as F12.
  - Ask in the command palette (⌘K) and in the review thread's composer (Q15).
  - **Chat overlay on every screen (#118):** a floating chat you can hide (the choice persists); on the Books screens a sentence sets that screen's filters, shown as chips you can edit, through Q16's typed filter objects. It is the guide's form outside the review. Part 1 (parser and tests, `src/domain/views/`) runs now; part 2 (the overlay) after Q15 and Q16 merge.
  - Owns `src/domain/views/`, `src/screens/views/`.
- [x] Q18 · Wave 3 gate (after Q16 and Q17)
  - Opus reviewer on the diff since 8875773 (Q15, Q16, Q17).
  - Verifier (Haiku) in the browser: every screen with the keyboard, under reduced motion, in each role.
  - Export the wave's transcripts to `docs/agents/transcripts/`.
  - Then Werner's review: copy, patterns, every screen.

## Loose ends from the wave 3 walkthrough
- [x] Q19 · Small clean-ups: the parser keeps "and" in a partner name ("Weber Systeme and") and offers suppliers as candidates for a name on sales invoices (only customers fit); review nits 10, 12, 14; the flaky accounts and partners tests (time out under parallel load); the review briefing keeps its first count ("168") while the header shows the live one ("166"), which reads as a mismatch.
- [x] Q20 · Answers above the chatbox, context in the card (Werner 27 Nov, #121)
- [x] Q21 · The tax advisor's record as a hand-over package (#124): sketch first, Werner picks; then the invite moves into sign-off, and a "still being reviewed" state before it
- [x] Q22 · Context questions that explain, not repeat (#128)
- [x] Q23 · Review page: briefing full width on top, chatbox at the bottom, a start button that starts the review (#131); "Why is this first?" explains the model and the three labels (#132)
- [x] Q24 · Less text by default in the review's replies: short answer, compact visual, details folded (#133)
- [x] Q25 · White cards and sections in the content area, no sand (#137)
- [ ] Q26 · The books screen tests are still flaky under a full parallel run (invoices failed once on 27 Nov after Q19's fix, passed alone and on rerun): find the real cause
- [x] Q27 · Full-width dividers everywhere (#139)
