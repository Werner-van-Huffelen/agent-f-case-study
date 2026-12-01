# Design rationale

The journey, the key screens and why they are shaped this way: what I tried and rejected, and how a new customer gets their own version.

Related: [customer document](customer-document.md) · [PRD](prd.md) · [decision log](decision-log.md) (numbers like #92 point there) · [agent log](agent-log.md)

*This document is kept up to date: every decision that changes the journey, a key screen or how a new customer is set up updates it in the same change. Last updated 28 Nov 2026, after decision #145.*

---

## 1. The idea in one paragraph

A migration is the moment customers lose trust: their data disappears into a system they can't see, numbers appear without explanation, and the questions that are theirs to answer get buried. So the product does the opposite. **It shows before it asks**, so the books arrive on screen before any question. **Every number opens** down to its source row. **It asks only what only the customer can answer**, most important first, and one answer covers many questions. And it ends in a **hand-over the tax advisor can check**, not in "import done". Every screen below serves at least one of the four points in the [product vision](prd.md#2-product-vision); a feature that served none was cut.

## 2. The journey

```
Welcome ─► Your books are in ─► Home ─► Review ─► Books ─► VAT ─► Hand over ─► Tax advisor's
(who are     (the replay, then     (what's  (one       (trace     (check)  and sign      audit report
 you?)        the overview)         next)    question   any                off)
                                             at a time) number)
```

| Role | What they get | Why |
|---|---|---|
| **Finance lead** (not an accountant) | The whole journey, and the only one who answers and signs off | They run the migration and must stand behind every number |
| **Tax advisor** (accountant, external) | The same books, read-only, no bank or contact details; before sign-off only the progress, after it an audit report | They check, they don't decide; and it's the customer's data (#124, #125) |
| **Managing director** | One screen, two lines: did it work, does anything need me? | That is their whole question; anything more is noise |

**What I tried and rejected for the journey**
- **An upload screen** to tell the story of the data going in. The engine has already run; a fake upload would be theatre. An arrival replay of the real loads shows the same moment honestly (#6).
- **Four separate onboarding features** (sign-in, replay, overview, setup questions). Merged into one onboarding, because it's one first impression, and the first session is where trust is won or lost (#19, #20).
- **"Migration mode, then ERP mode"** (sidebar option B), or onboarding only on home (option A). I chose option C: the normal ERP sections from day one, plus one "To review" inbox for the migration. The customer learns the product they'll keep using, and the migration is a task inside it, not a separate app (#85).

## 3. The key screens

### Welcome and onboarding
**What it is.** A sign-in page in the onboarding's look; any e-mail and password work, and a team member's address signs in as them (#182). Then the arrival replay plays the engine's real loads one by one, the failed bank load included, ending on the books balancing.

**Why.** "Show before you ask": the customer watches their books arrive before answering anything. The failed load stays in the list, in the error colour, with its retry next to it. Hiding it would be the first broken promise (F1, F14).

**The onboarding (#146, #199, #200, #217).** A guided overlay: welcome; the records found, counting up while the loads play; the key figures, with "Looks alright" or "Something seems off" (a note for the tax advisor); connect your e-mail (replies and invoices; bank statements are the bank's, #223); connect your bank, for the statements still to come, since the ones so far came in as a file (simulated, marked Demo, and the same connection the hand-over reads its balances from); then "You're all set", with the things to review and two ways on: Start review, or Skip for now to home.

**Proof before confirming (#157).** A first-use walkthrough as the finance lead showed that "Looks alright" meant nothing without something to compare against. So the key figures step puts the old system's own totals, from its export, beside what came over, with a check per row, and, under "Still open today", shows what is unpaid as a sum before anyone confirms: open receivables, minus the open credit notes the old system keeps apart, gives receivables after credit notes, with a line that the tax advisor decides which figure counts; then open payables. Each row says in a few words what it is (#227). The records appear only with the load that brought them, and one line says what didn't come over and why nothing was lost.

**Rejected.** "Watch your books arrive" ending on the balance and one line about the questions (#92). A mocked sign-in with a password (#6).

### Home: the overview
**What it is.** "Welcome, Dwight." Then three things, in order:
1. **Key figures:** debits and credits, each marked Balanced; open receivables, marked Provisional while questions are open; open payables.
2. **What's next:** numbered steps, each with one line on why and its own button. The step to do now carries the page's one coral button.
3. **What came over:** one row per kind of record, with columns for duplicates, corrected, with questions, and a "ready" bar. The engine's details sit on each row as small chips.

The same page is home from then on: the sidebar's Home and where the app opens when you come back (#141 to #145).

**Why.**
- One page answers "what arrived, can I trust it, what do I do next". A second home with different figures was a second answer to the same question.
- Numbers line up in columns: zeros are muted, amber means look here, a dash means the engine reports nothing.
- Duplicates are shown where the engine actually counts them (on the invoice export as a whole, and customers flagged as possible duplicates), never split by a guess.
- An open-items figure is a list of invoices, so it opens that list, filtered, not a side panel (#135).

**Rejected.**
- Home and arrival as two pages (#145).
- A table with a free-text detail column (#141).
- "Answer 168 questions" and "Read 4 findings" as link-only steps; it wasn't clear what a finding was or why it mattered (#142).
- A button and a search field in the header next to the card's button (#144).
- The earlier home: 485 words and 14 headings (#90).

### To review: one conversation
**What it is.** A briefing on top: Do now, Next and Can wait, with counts, money and a time estimate. Below it, one conversation (built with A2UI) that asks one question at a time:
- The card holds the context: the question, the records, and where the suggestion comes from.
- The answers sit as buttons above the chatbox. The suggested one is coral and records at once; any other answer shows its effect first and then asks to confirm.
- Every answer can be undone until sign-off. Context questions ("What changes in my books?", "Why is this first?") explain; they don't repeat the card.
- A paperclip in the chatbox takes a file. A CSV of customers, suppliers or invoices is read in the browser, and a card shows the new rows and the list they go to. A PDF or photo gets an example reading, marked Demo (#177).
- A second tab, Your changes, lists every answer, rule and added record, each with Undo, Change or Remove (#176).

**Why.**
- **168 questions are about 10 decisions.** The data groups into 11 root causes, so one answer often settles a whole group ("Answer all 37").
- **Not equally important.** Each question gets an urgency score from consequence (40), money at risk (30), whether it unblocks others (15) and how quick it is to check (15). The labels: Do now from 60 (it changes the VAT owed), Next from 40 (money not yet settled), Can wait below (no amount changes): 2 / 51 / 115. VAT comes first because a wrong VAT id costs more than a large but harmless classification (#2, #65, #66, #213).
- **The finance lead isn't an accountant.** Every suggestion says where it comes from and what it changes, in plain words with the standard finance terms kept (#104, #105, #128).

**Rejected.**
- Ordering by the engine's `amount_affected`: it gives the riskiest questions (VAT id, missing country) no amount, so they'd come last (#2).
- A priority list, a kanban board by urgency, a focus card plus table (concepts A to C, #99).
- Four side-panel variations of a guide next to the list (#115).
- Answers inside the question card (#121).
- Long five-paragraph replies; replies now lead with one or two sentences and fold the rest (#133).

### Open any number: the lineage panel
**What it is.** Every amount is a button. It opens "Where this number comes from": the invoice, its rows in the export, the load, the postings, and any later correction. Totals break down to the records behind them.

**Why.** "Nobody trusts a number they cannot open." The tax advisor wants to trace any figure; the finance lead wants to show anyone where a number came from. It's the same panel for both, so they look at the same numbers.

**Rejected.** Every figure opening the panel, including lists. A list of invoices opens as a filtered list instead (#135).

### Books, and asking for your own view
**What it is.** Invoices, Bank, Accounts, Customers, Suppliers and VAT as ordinary product screens. On each, a chat you can hide turns a sentence into filters: "all credit notes over 1.000 € from March to June". What it understood shows as chips, and the count in the chat is the count under the table (#30, #118).

**Why.** The customer keeps using these screens after the migration. Asking in their own words avoids building a filter UI for every question, and every phrasing is tested (EN and DE) because the parser is deterministic.

**Rejected.** A language model behind the parser for now: it would need the data to leave the machine (#11).

### Hand over and sign off; the tax advisor's audit report
**What it is.** A checklist: the books balance, Do now open, tax questions open, other questions open, findings to read. "Sign off the books" asks first, with what's still open and that no answer can change afterwards. Signing invites the tax advisor, read-only. The advisor then gets an audit report: what was left open at sign-off first, then the decisions that change VAT, then the rest as counts (#123 to #126).

**Why.**
- The goal is books ready for the first VAT return, not "import done". So the sign-off message only says "ready for the first VAT return" when nothing is open (#126).
- The tax advisor should receive a finished migration, not the finance lead's to-do list (#124).

**Rejected.**
- Blocking sign-off while Do now questions are open. It never blocks (#89), but since #157 it is a deliberate choice: the button isn't coral while Do now questions are open, and the dialog asks for a tick ("I understand…"). It names the person invited, takes a note for them, and afterwards says what happens next.
- The VAT return by quarter first, or changes by kind, as the report's structure (#125).
- A one-click sign-off (#123).

### The shell
**What it is.** The sidebar sits straight on a sand canvas, always the window's height, collapsible to icons. The content is one white card that fills the width; on wide screens the page centres inside it, up to 1920px, with white on both sides (#253). Each page has its own header. The role switcher is at the foot of the sidebar. A floating "Ask ⌘/" chat appears on every page without a chatbox of its own (#74 to #101, #119, #129, #140).

**Rejected.** A top bar with a breadcrumb (#98). A sidebar wider than a quarter of the screen (#74). Per-screen narrow reading columns (#119). An "Ask your guide" header button as well as the floating chat (#129). A migration guide in the overlay: it became Search and filter, a tool to find and steer, since the review already walks through the questions (#205).

## 4. How the screens look, and why

| Rule | Why | Rejected |
|---|---|---|
| **One coral button per screen:** the step to do now | One clear way on; Agent F's own CTA colour (#54) | A gradient brand button (#56); a CTA in both header and card (#144) |
| **Little text:** about 80 words per screen before anything is opened; home, the summary, up to 210 | People scan; detail goes behind a fold or into the lineage (#90, #94, #133, #134, #143) | Paragraph explanations by default |
| **Colour carries meaning, always with its word:** red Do now, amber Next or Provisional, green Balanced | Signal at a glance, readable without colour (#93) | Grey badges everywhere |
| **White cards inside the content, no boxes in boxes, no bullets, full-width dividers** | A calm, clear hierarchy (#127, #137, #139) | Sand cards on white; bordered boxes inside cards |
| **Standard finance terms, plain sentences** | Users know "receivables" and "VAT id"; awkward phrasing was the problem, not jargon (#105) | Paraphrasing every term (#104) |
| **Agent F's look on my own design system** | Feels like the real product; the system was already accessible and themable (#5, #51) | A new small system (#5); uppercase buttons (#58) |

## 5. The brief's "things to think about", answered

| The brief says | The product's answer |
|---|---|
| The finance lead is not an accountant. The tax advisor is. They look at the same numbers. | Same screens and the same lineage panel, but different jobs: the finance lead decides in plain words; the advisor gets read-only books and an audit report. |
| Nobody trusts a number they cannot open. | Every amount is a button that opens its source; lists open as filtered lists. |
| There are 168 open questions. They are not equally important. | 11 groups by root cause, an urgency score per question, VAT first, one answer for a whole group. |
| Something will be missing, wrong or still loading. | The failed load stays visible; a missing value says "unknown", never a guess; open receivables are marked Provisional while questions are open; four things the engine didn't ask about are shown as findings. |
| This is the customer's data. Decide who sees what on screen. | Roles and permissions come from the profile; the tax advisor never sees bank or contact details; the managing director sees two lines. Nothing leaves the machine. |
| The next customer is not a tool wholesaler. | Everything specific to Nordlicht lives in a profile; see section 6. |

## 6. How a new customer gets their own version

Nothing in `src/` names Nordlicht, tools or wholesale; a check script fails the build if it does. A customer is one folder:

| In `customers/<id>/` | What it sets |
|---|---|
| `profile.json` | Name, locale and language, chart of accounts, brand colours, roles and what each may see and do, the team (names and e-mail addresses), and the customer's own words (`{vocab.customer}`) |
| `profile.json` → `priorities` | How questions are scored and ordered: the weights, the thresholds for Do now and Next, which kinds come first |
| `strings/<area>.json` | Every word on screen, per screen area, per language; German sits beside the English as `<area>.de.json` |

- **Create one:** `npm run new-customer <id>` copies the template and fills in what it can.
- **Open it:** add `?customer=<id>` to the address.
- **Validation:** a profile that's incomplete fails with a list of what's missing. A key that's defined twice also fails.
- **Unknown question types:** get a generic card instead of breaking.
- **Proof:** a second customer, `example-saas`, a software company with different words, colours and priorities, runs on the same code, and a test checks it.

**Rejected.** A copy of the code per customer, which the brief rules out. A fixed time target for setting one up (#15): we'll rehearse it and time it instead. Hard-coded roles: they come from the profile, so a company with a controller or two finance people works too (#14).

**Not yet.** German for the whole UI is being translated.

## 7. What I left out, and why

| Left out | Why |
|---|---|
| Uploading files to a server, reading PDFs for real, real sign-in, a backend | The engine has already run and the brief gives its output; these would be theatre in a click-dummy. A CSV attached in the review is read in the browser; a PDF gets an example reading marked Demo (#177) |
| A language model behind the guide and the filters | It would mean sending customer data to a service; the scripted version is testable and the interface is ready for a model later (#11) |
| Editing invoices, comments between users, a DATEV export | Outside the journey from first login to trusting the result |
| Mobile layouts | The finance lead does this at a desk; the layouts reflow but aren't designed for a phone |
| Learning rules for invoices after go-live | Described in the vision; applying one answer to all matching invoices is built, the rest is not |
| Outside lookups (VIES for VAT ids, a company register) | Designed as suggestions with their source, not run: the data stays local (#100) |

## 8. Change log

| Date | Change |
|---|---|
| 28 Nov 2026 | First version, covering decisions #1 to #145; the onboarding overlay and company details (#146) noted as in progress. |
| 28 Nov 2026 | Trust gaps from the first-use walkthrough (#157): proof against the old system in the onboarding, a home that counts only open questions, findings that can be marked read or noted, and a deliberate sign-off. |
| 28 Nov 2026 | Review speed (#160): payments show sender, customer or not, and reference; "nothing fits" said plainly; candidates labelled by fit; set answers say "all N", the engine's most-picked first. |
| 28 Nov 2026 | Name matching (#174): one rule for who sent a payment across the card and the match view; a sender that fits several companies is never filed under one. |
| 28 Nov 2026 | Files in the chatbox and Your changes (#176, #177): a CSV lands in the right list, a PDF gets a reading marked Demo, and every change of the review is listed with a way back. |
| 28 Nov 2026 | Sign in (#182): the role cards are replaced by a sign-in page in the onboarding's split frame; the role switcher stays in the sidebar. |
| 28 Nov 2026 | Before you hand over (#201): bank movements against the statement, VAT of months already filed, opening balances on the cut-off date, and the tax settings, as four rows on the hand-over page. |
| 28 Nov 2026 | Before you hand over (#204): connect your bank account (simulated, marked Demo) for the statement balances; tax settings prefilled from the old system, marked Demo, to confirm. |
| 28 Nov 2026 | Connect your bank in the onboarding (#217): after the e-mail step, framed for the statements to come; the hand-over's bank row then reads the balances with one click. |
| 28 Nov 2026 | After the final walk (#222 to #224): the review runs by label (Do now, Next, Can wait), bank statements come only from the bank and the Bank page says so, and Search and filter no longer opens by itself. |
