# Agent F case study: plan of attack (v1)

Role: Product Design Engineer. Take-home, 2–3 days, then a live walkthrough, then a live session building a version for a new customer.
Data: `engine-output/` (downloaded from the shared Drive folder, 25 Nov 2026). Treat as real customer data: nothing goes to an outside service.

---

## 0. Who Agent F is, and what that changes (researched 25 Nov 2026)

**The company.** agent-f.ai, Berlin. "AI-native ERP" for growing companies, positioned against SAP. Founded 2025, team of ten, **$4M pre-seed announced 10 Nov 2026** (Alpha Edison lead; angels include n8n's founder and SAP's former CTO). They start with German tech companies from Series A, then Mittelstand. DATEV, banks, Stripe and so on as integrations. Data hosted in Germany, GoBD, audit trail.

**The people likely in the room.**
- **Felix Schläger**, sole founder and CEO. The brief is signed felix@agent-f.com, so he wrote it and will probably run the walkthrough. Background in finance and at Interactive Brokers, building database systems. He will check your numbers.
- **Paul Ohlhaut**, CTO. Twelve years at Amazon, then early Snapchat. **That's why the brief suggests a press release + FAQ: it's Amazon's "working backwards" PR/FAQ.** Write a proper one (press release up front, then customer FAQ, then an internal FAQ). Done well, it's a quiet signal you know where it comes from.

**The case is the job description.** The Product Design Engineer posting reads like the brief:
- "A migration experience people can follow… upload progress, missing information, validation errors and next steps."
- "Interfaces that earn trust. Help users see where a figure came from, understand a proposed change and review it before approval."
- "A founder looking at their finances for the first time and a controller investigating a discrepancy need different levels of detail." = finance lead vs tax advisor.
- "Configuration-driven interfaces, where shared rules and data determine how a screen is assembled." = the "next customer" requirement.
- Their example: "a customer uploads a file and sees a different total from the one they expected." = the receivables finding: the summary's €5.2M leaves out €0.56M of open credit notes (C6).
- "A misleading balance, missing transaction or incorrect status can be a financial emergency even when the page loads normally." = the "overdue" wording and the 17 future-dated payments.
- Also: accessibility, keyboard use, a design system others use, reviewing agent code, owning an activation measure.

**Their own words to build on** (use the ideas, not as quotes pasted everywhere):
- "keeping every number explainable and every consequential action under clear control" (careers page)
- "hand the result to a finance professional who signs it off" / "Nothing goes out without a human signature" (funding announcement)
- "A migration is finished when the first month closes cleanly in the new system, not when the import runs." (blog: ERP migration). Make this the end state of the journey: sign-off is "ready for the first VAT return / first close", not "import done".
- "Open items must add up exactly to the receivables and payables balances." (same post). That's your reconciliation check on the arrival screen.
- Values: "Structure over noise", "Compounding clarity", "Quiet confidence".

**Their approval model already exists, so use it.** Their blog post on AI accounting accuracy proposes three tiers:
- Tier 1, high confidence and low risk: bulk approval plus a monthly sample.
- Tier 2: one person approves each.
- Tier 3, low confidence or high risk: "tax-relevant accounts… changes to master data", two people.

It also warns that "one systematic error repeated five times" is worse than five random slips, and names **override rate per tier** as the measure. That maps one-to-one onto the data:

| Their tier | Our decisions |
|---|---|
| Tier 3 (tax, master data) | partner K00059's VAT id (€81.7k zero-rated), partner K00018's missing country (€165k), partner K00026's VAT id, the partner merge |
| Tier 2 | The 89 classifications. They're a *systematic* pattern: 3 descriptions. Decide once per description. |
| Tier 1 | 24 rounding cents, 18 × €10 overpayments: bulk accept, show a sample |
| Not asked (engine gap) | 4 overpayments after corrections, 17 future-dated payments |

Saying "I sorted the 168 by the three tiers from your own post on AI accuracy, and found the engine had put tier 3 questions at the bottom" shows you read their thinking and then went further.

**Their north star is "live ARR"**: signed → live → paying. The Forward Deployed Engineer role (German required, owns migrations, measured on **time to live** and **hours per account against what was sold**) is the person who'd set up the next customer. So the story for a new customer is **an FDE fills in a settings file, and no engineer has to change the code**. That ties your design to their unit economics. Say so.

**The new customer in the live session** will most likely be one of their target segments: a **Series A SaaS company** (subscriptions, Stripe, deferred revenue, USD customers), a hardware/"Atoms" startup, or a Mittelstand firm. Prepare a SaaS profile first.

**Visual tone.** Warm off-white, coal black, sand accents, a condensed display face, calm. Their product shell should feel like that ("quiet confidence"), with the customer's own accent coming from the profile. Don't copy their logo or marketing art.

**German isn't required** for this role, so an English UI with German accounting terms kept, plus a DE switch through the profile, is fine.

---

## 1. What this case is really testing

Most candidates will build "a dashboard with a decisions list". The brief is quietly testing five other things, in this order of weight:

| # | The real test | Where the brief gives it away | Weight |
|---|---|---|---|
| 1 | **Did you read the data like a detective?** | "Nothing else is documented. Part of the work is finding out what the data says." | Very high. This is the filter. |
| 2 | **Can you turn 168 questions into a few decisions?** | "There are 168 open questions. They are not equally important." | Very high |
| 3 | **Does a new company get its own version from a settings file, not a copied and edited project?** | "the next customer can get their own version without a copy of your code" + the live second half | Very high. You'll be tested on it live. |
| 4 | **Do you design for trust and failure, not the happy path?** | "Nobody trusts a number they cannot open." "Something will be missing, wrong or still loading." The failed load-03. | High |
| 5 | **How do you direct agents, and what do you decide yourself?** | Agent log, "what they got wrong and how you caught it" | High. It's your daily practice, so it's an easy win if you log from minute one. |

Less relevant (do it well enough, don't over-invest): visual polish beyond clean and calm, animation, many screens, the managing director's view, a full tax-advisor app, auth, a backend.

---

## 2. What the data actually says (the findings that make you stand out)

Verified by script against the files. These are the moments for the walkthrough: "here's what I found that the engine didn't tell you".

### 2a. The 168 questions are really ~10 decisions

| Type | Count | Money | What it really is | Treatment |
|---|---|---|---|---|
| `uncertain_classification` | 89 | €1.07M | **Only 3 descriptions**: "Beratung Digitalisierung" (37), "Schulung + Reise" (27), "Wartung und Lizenz Paket" (25). The model suggests **different accounts for the same description** (e.g. "Beratung Digitalisierung" → 6837, 6300, 6600, 6825). | Decide once per description (or per supplier+description), apply to all. 89 clicks become 3 to 6 rules. The biggest win in the product. |
| `rounding_difference` | 24 | €0.24 total | 1 cent each. Suggestion is always "no change". | One "accept all" with a preview. Should never cost the finance lead attention. |
| `overpayment` | 18 | €180 | All exactly €10.00 (one €10.01). Looks like a systematic customer habit or fee. | One batch decision. Worth asking "why €10?" |
| `unmatched_receipt` | 25 | €14.5k | Money in, reference just "Rechnung", unknown sender | Real work, but small money. "Leave open" is the default. |
| `unexplained_refund` | 8 | €2.4k | Money out, which credit note? | Small, needs a picker. |
| `possible_duplicate_partner` | 1 | none shown | K00161 is an exact copy of K00004 with zero invoices | Trivial merge. |
| `missing_country` | 1 | **"null"** | partner K00018: 12 invoices, **€165k**, some billed in USD, all booked at German 19 % VAT | Hidden high stakes. The engine says "no amount". It decides the VAT treatment of €165k. |
| `malformed_vat_id` | 2 | **"null"** | **partner K00059 (FR), VAT id "n/a", 11 invoices, €81.7k booked as zero-rated intra-community supply (4125).** Without a valid VAT id, that zero rate doesn't hold: roughly €15.5k of German VAT at stake. Plus partner K00026 (DE12345), 9 invoices, €95.8k. | **The most important question in the whole set, and the engine ranks it with no amount.** Put it first. |

So the ordering is not by count and not by `amount_affected`. It's by **consequence**: tax risk first (VAT, country), then money that's wrong, then housekeeping, then cosmetic. The engine's own "amount affected" field is misleading for exactly the questions that matter most. That's your headline insight.

### 2b. Things the engine got wrong or didn't flag ("something will be missing, wrong or still loading")

1. **4 overpayments with no decision.** 22 invoices are `overpaid`, but only 18 have a decision. The 4 missing ones (RE-2026-00194, -00598, -00798, -00964) are invoices that were **corrected downward in the October delta export after the customer had already paid the old amount**: about €4.4k sitting on customer accounts that nobody is asked about. Root cause chain: correction → overpayment → no question.
2. **17 bank transactions dated after the bank statement was loaded.** Load-04 finished 3 Nov, but 17 transactions are dated 4 to 15 Nov, and they mark invoices as paid. Either the data is wrong or "paid" is premature. A tax advisor will catch this. Show it.
3. **Currency mismatch in D0109**: the title says "0.01 USD", `amount_affected` says EUR.
4. **"Overdue" is a strong word.** 348 invoices (€4.87M of €5.2M open receivables) are "overdue". The old system exported every invoice as "open"; "overdue" just means "no payment found on this one bank account". For a managing director, "€4.9M overdue" is a panic number. Say what it is: "no payment found yet".
5. **Credit notes are posted as negative debits** (e.g. 1200 debit −8,446.30) rather than on the opposite side. The books balance, but an accountant will frown. A tax-advisor-lens detail.
6. **Corrected 26 Nov (decision log C6): open receivables (€5,216,558.36) are the open invoices only; the €560,940.33 of open credit notes are left out, not netted off.** Credit notes carry a negative gross but a positive open amount. Adding them in gives €5,777,498.69; netting them off would give €4,655,618.03. Which one the customer should see is a question for the tax advisor, and a "found while checking" item. The lineage view should show the split.
7. **History order is row order, not time.** For 6 corrected invoices the "corrected" row sits *before* the "open" row in the same file. The engine booked the corrected one (correct), but "oldest first" isn't literally true. Show versions with their source row, don't imply time.
8. **Load-03 failed** at reconcile after 811 rows, nothing booked, retried 25 min later as load-04. This is a gift: show it honestly in the timeline ("we tried, it timed out, nothing was booked, it worked the second time"). Hiding it is what loses trust.

### 2c. Trust facts the data gives you for free

- Every invoice has `source` (file, row, load), `history`, `postings`, `decided_by` and `confidence`. Lineage is fully possible: number → invoices → postings → source row → load.
- 1,558 invoices by rule (confidence 1.0), 212 by model; all 89 below 0.80 are already in the decisions. Bank: 1,163 by rule, 166 by fuzzy reference (0.82 to 0.96), 33 unmatched, all with a decision.
- `model_input: "description and supplier category only; no names, IBANs or amounts"`. Show this. It answers "where did my data go" before anyone asks.
- Books balance: €24,929,183.08 debit = credit. Totals by currency in `summary.json` match a recompute.

---

## 3. The idea (one sentence you repeat all the way through)

> **"Watch your books arrive, make the few calls only you can make, and open any number."**

Three principles, each tied to a brief line:

1. **Arrival, not a black box.** The first screen is the story of the move: four loads on a timeline, the failed one included, what came in, what didn't, how sure the system is.
2. **Decisions, not questions.** 168 questions are grouped by root cause and ordered by consequence. Each decision shows its effect on the books before and after. Batch where the answer is the same.
3. **Every number opens.** One lineage panel, used everywhere: total → the invoices behind it → postings → the source row in the export → which load → who decided (rule, model, person) and how sure.

The Galvany bridge (say it in the walkthrough, briefly): *"At Galvany our agent checks every signed offer and a person signs it off. Every finding names its page. People didn't want AI to approve on its own until it had earned it. This is the same shape: the engine does the routine, the customer makes the calls only they can make, and every number names its source."*

---

## 4. The journey and the screens (finance lead first)

Keep it to 5 screens + 1 panel. Polished and finished beats broad.

**Update 26 Nov (decision log #19):** Werner made the onboarding on first open a Must: it's the first touchpoint for most customers, and the moment we have to earn their trust from the first minute. It strings screens 0 to 5 together in the brief's four steps (watch the books arrive, understand what happened, decide, show where a number came from), led by the guide. Specified as F17 in `docs/prd.md`.

0. **Sign in (light, no real auth)**
   - "Welcome, Nordlicht Werkzeuge" (name and accent from the profile), then a choice of who you are: Finance lead · Tax advisor · Managing director, taken from `summary.users`.
   - It's how the walkthrough switches roles, and it shows "who sees what" from the first screen. Each role gets a one-line description of what it can see ("books and lineage, read-only").
   - Remember the choice, so a reload goes straight to the app. A small "switch role" control stays in the account menu.

0b. **Arrival: the loading state (Werner, 25 Nov: wanted before the outcomes are shown)**
   - **Not a spinner.** A replay of the migration, driven entirely by `summary.loads` (timestamps, files, status, `rows_processed_before_failure`) and `summary.counts`. Nothing is made up for the animation.
   - Steps appear one by one, each with its date, file and outcome as numbers count up:
     1. *Your export, received 1 Oct* · invoices.csv, partners.csv · 1,877 rows read → 72 duplicates removed → 1,770 invoices, 161 customers and suppliers
     2. *October update, 31 Oct* · 17 invoices corrected
     3. *Bank statement, 3 Nov 07:30* · **stopped after 811 rows, nothing booked**, safe to retry (shown in error colour, stays visible, not hidden after the retry)
     4. *Bank statement, retried 08:05* · 1,329 of 1,362 payments matched
     5. *Checks* · books balance (€24,929,183.08 on both sides) · open items add up
   - Ends on the outcome: "Your books have arrived. 168 questions in 11 groups need you, start with VAT." Then it moves into the arrival overview below.
   - About 8–10 seconds the first time. **Skip** button, `prefers-reduced-motion` shows the end state at once, and after the first visit it doesn't replay (a "replay" link stays on the timeline, useful in the recording).
   - **Real loading states too, from the same component:** if a load in the data has `status: "running"`, the step shows as in progress and the screen says what's ready so far and what isn't, instead of pretending everything is done. If the API call itself is slow, show a skeleton of the timeline, not a blank page. That covers the brief's "still loading" with real states, not just a show.
   - Role differences: the managing director gets the short version (steps collapse into one line plus the outcome); the tax advisor sees the file and row counts in full.

1. **Arrival overview: "Your books have arrived"**
   - Load timeline (the same steps, now static and clickable): load-01 initial export → load-02 October delta (17 corrections) → load-03 failed, nothing booked → load-04 retry, succeeded.
   - What loaded: 1,877 rows read → 72 duplicates removed → 1,770 invoices, 161 partners, 1,362 bank transactions, 0 rejected. Each figure opens.
   - How sure: rule / model / person split, as a calm bar, not a gauge.
   - "Books balance" with the actual figures, opening into the postings.
   - What needs you: "11 groups of questions, start with the one about VAT." (Tax 3 · Bookings 3 · Payments 3 · Housekeeping 1 · Safe to accept 1)
2. **Decisions** (the heart)
   - Grouped list: tax first, then money, then housekeeping, then "safe to accept" (rounding). Each group says why it's there.
   - Decision detail: the question in plain language, the evidence (invoice, transaction, partner, source row), the options with **effect on the books** shown as a before/after, the suggestion and why, and "applies to 37 invoices" with the list.
   - Batch for rounding, €10 overpayments, and per-description classification.
   - Undo. Every decision records who, when, and what changed.
   - The 4 hidden overpayments and the 17 future-dated transactions appear as **"Found while checking"**: things the engine didn't ask but you should know. This shows the design catching the engine.
3. **Books** (the ledger, for anyone who wants to look)
   - Invoices and bank, filterable. Accounts view with balances. Every amount opens the lineage panel.
4. **Lineage panel** (one component, everywhere)
   - Total → breakdown → records → postings → source (file, row, load) → versions → decided by + confidence. The open-receivables subtraction is the demo moment.
5. **Hand over / sign off**
   - Readiness: open decisions, what's still a choice the finance lead deliberately left open (e.g. unmatched receipts "leave open"), known issues.
   - Invite the tax advisor (read-only, books + lineage). A sign-off summary: what the engine decided, what you decided, what's still open, and why.
6. **Role lenses on the same data** (light-touch, via config, not separate apps)
   - Tax advisor: account-first, SKR04 numbers, debit/credit, postings, decision log. Accountant vocabulary.
   - Managing director: one screen. "Did it work? Does anything need you?" Answer: yes, books balance; two VAT questions are with your finance lead.
   - Finance lead: plain language, account names before numbers ("Consulting fees (6825)").

**States to design on purpose** (the brief asks for it): still loading (a load in progress), failed load (retry, nothing booked), a number with an open decision behind it (shown as provisional), missing data (no country: show "unknown", never invent), no access (tax advisor sees no "decide" buttons; MD sees no IBANs).

**Privacy on screen:** IBANs and e-mails masked by default, shown on demand to the finance lead. Tax advisor sees books and lineage, not contact data. MD sees totals only. Surface the "model saw only description and category" line in the lineage panel.

---

## 4b. Visual direction and design system

**Reference:** `~/Documents/Case study/Inspiration/original-…mp4`, plus nine stills in the same folder (26 Nov; read in `docs/design-direction.md`) (Dribbble, 19 s, a team chat app called "Conceptzilla"). What to take from it, and what each piece becomes here:

| In the reference | In our product |
|---|---|
| Three panes: nav, content, a right-hand **Info panel with tabs** (Info, Pins, Files, Links) | Nav (Arrival, Decisions, Books, Hand over) · content · the **lineage panel** on the right with tabs: *Where from* · *Postings* · *Versions* · *Who decided* |
| **Command palette** with tabs (All, Threads, Members, Files), recents grouped by day, keyboard hints (↑↓ Move, ↵ Select, / Command, esc) | **"Open any number"**: ⌘K, type `RE-2026-00098`, `Schneider` or `1200`, with tabs for All · Invoices · Partners · Accounts · Decisions. Keyboard use is in the job posting. |
| Breadcrumb in the header (Website / v3.0 / UI-kit design) | The lineage path: Open receivables / partner K00004 / RE-2026-00098 / row 273, load-01 |
| Counts next to sidebar items | Decisions left per group (Tax 4 · Bookings 3 · Payments 3 · Safe to accept 2) |
| "Thread activity" strip of small squares | The **load timeline**: four squares, one red (load-03 failed), then green |
| Small role badges (Design, Management) | Role badges: Finance lead, Tax advisor (read-only), Managing director |
| Restraint: greys, one black primary button, hairline borders, generous spacing | The same, warmed toward Agent F's off-white and coal, with the customer's accent from the profile |

Use it for structure and restraint only. It's a chat app, so don't copy its layout literally or its look. More references will follow from Werner.

**Design system: Werner's decision (25 Nov) is to build on his design system in `~/Documents/Design system`.** React 19 + TypeScript + Vite + Vitest, plain CSS with BEM classes, tokens in `src/styles/design-tokens.ts`, its own `CLAUDE.md` with rules for agents. Its gold, near-black and warm greys already sit close to Agent F's palette.

What exists and where it goes:

| Our need | Component(s) |
|---|---|
| App shell, nav with counts | `SidebarNavigation` (`sections-subheadings`), `NavItemBase` with `badge` |
| Arrival figures | `MetricItem` (`simple`), `ChartMini` |
| Invoices, bank, accounts, decision lists | `Table` (sortable, selectable, `render` per column) + `Pagination` |
| Status, tiers, roles, decided-by | `Badge` (12 colours, dot), `Tag` |
| Panel tabs, filters, role switch | `ButtonGroup` |
| Decision options | `RadioGroup` (`radio-button` / `icon-card`), `Select` for accounts |
| Actions, batch accept | `Button` (`primary`, `secondary`, `loading`) |
| Account menu, row actions | `Dropdown`, `NavAccountCard` |
| Rule / model / person split | `PieChart` (donut) or a bar; not a gauge |
| Tax advisor, MD | `Avatar`, `AvatarLabelGroup` |

**Missing pieces. Build these in `src/components/`, following its rules:** `Tabs`, `SlideoutPanel` (the lineage panel), `CommandPalette` (from the reference), `Breadcrumb`, `Alert` / `Banner` (failed load, "found while checking"), `Timeline` (loads), `Modal` (confirm a batch), `Checkbox`, `Tooltip`, `EmptyState`, `Skeleton`, and `Amount` (always shows currency, formats by locale, opens lineage). That's about 12 components, so keep them small.

**Before building, four things to sort out:**
1. **Theming doesn't work yet.** The component CSS has **826 hard-coded colour values and no CSS variables**. The "next customer" profile needs to swap at least the accent and logo. First job: move the CSS to `var(--…)` custom properties generated from `design-tokens.ts`, so a profile can override them. It's a well-bounded agent task with a clear check (grep for leftover hex values, compare screenshots before and after), so it makes a good agent-log story too.
2. **Make it neutral.** Classes are `galvany-…`, imports are `@galvany/design-system`, and there's a GALVANY logo. For a repo you send to Agent F, rename the prefix (e.g. `ds-`), remove the logo and the `features/` folder (Feinplanung, Lead Qualification), and leave out `.git` history, `server/` and `.fig`. Copy `src/components` + `src/styles` into the case repo; don't fork the whole project.
3. **Font.** TT Interphases Pro is referenced but not bundled (no `@font-face`). On a clean checkout it falls back to the system font. Either pick an open font for the case repo (e.g. Inter) or confirm you're licensed to ship it.
4. **Strings.** The system's rule is "no copy in JSX, everything through `t('key')`", but there's no i18n setup in the repo, only per-feature string files. That rule fits our customer profile well: the profile's vocabulary *is* the string table. Build a small `t()` that reads from the profile.

Keep the system's `CLAUDE.md` rules (check `src/components` first, extend via props, no inline styles, no new colours) and add a short section for this product (the `Amount` rule, the lineage rule, money as decimal strings). That file is your strongest agent-log evidence: "here's the context I gave the agents".

---

## 4c. The guide: a conversational layer (Werner, 25 Nov, decision log #10)

**The idea.** Like Claude: the tool walks the customer through the migration in a conversation. It explains what arrived, asks the open questions one at a time, clarifies when the customer is unsure, and says what changed after each answer.

**Why it's strong here.**
- Agent F's homepage already sells "conversational finance: ask your ERP anything". A guide for onboarding is the same promise, earlier in the journey.
- The finance lead isn't an accountant. A guide that says "this one matters because it affects your VAT return" does what a list can't.
- It's a direct answer to the role's "make complex financial work clear, usable and easy to start".

**Where it can go wrong, and the design answer to each:**

| Risk | Design answer |
|---|---|
| Chat is slower than a list for 168 questions | The guide works at the level of the **11 groups**, not single questions. "These 24 are one cent each. Accept all?" is one turn. |
| A chat hides the overall picture | The guide is a **layer over the three panes, not a replacement**. The decisions list, books and timeline stay visible, and every answer in the conversation updates them. The customer can leave the conversation at any time and use the screens. |
| The AI states a number that isn't in the data (their own blog calls this "fabrication") | **Every number in the guide is an `Amount` component**: it comes from the data and opens the lineage panel. The guide never writes a figure as free text. |
| Answers typed as free text are ambiguous | Every question offers the **decision's options as buttons** (from `decisions.json`), with the effect on the books shown before confirming. Free text is for "why?" and "what does this mean?", not for making the decision. |
| Customer data sent to an outside model (the brief: "Do not send it to a service you would not send real customer data to") | See the open choice below. |
| Different per customer | The guide's script, tone and order come from the **customer profile**, so it's also part of the "next customer" story. |

**Layout.** The guide is docked like Claude's side panel: open at first login, right after the arrival replay ("Your books have arrived. Shall we go through the 11 groups? Tax first."). It collapses to a bar when the customer works in the screens. The lineage panel opens as a slide-out over the content, so the guide and lineage don't compete for the same space. The command palette (⌘K) stays as the fast path for people who know what they're looking for.

**Decided (Werner, 25 Nov, decision log #11): A, scripted, with B as the next step.** Build the guide as a small engine with one interface (`nextTurn(state) → message + options`), so a model can replace the script later without touching the screens. In the rationale, show what a model would see (the decision, its options and evidence ids, the profile's vocabulary) and what it wouldn't (names, IBANs, e-mail addresses, raw amounts unless needed).

**The options that were considered:**
- **A. Scripted guide on the local data (recommended for the case).** The conversation is generated from `decisions.json`, the grouping rules and templates in the profile. "Why?" answers come from `why_suggested`, the evidence and the lineage. Nothing leaves the machine, it's fully testable, and it never makes up a number. In the walkthrough, call it what it is: the conversation design, ready for a model.
- **B. A real LLM (e.g. Claude) behind the guide.** More natural to talk to, but customer data goes to an outside service, against the brief's rule unless you strip it first (like the engine does: "description and supplier category only; no names, IBANs or amounts"). It also needs evals, which are hard to finish in 2–3 days.
- **A with B as the next step** is the strongest story: build A, show where a model would plug in, and which data it would and wouldn't see.

---

## 5. "The next customer is not a tool wholesaler" (the live second half)

This is where most candidates fall over, and where you can shine because you'll practise it.

Build the app as **generic product + customer profile**:

```
engine-output/          ← the API responses (per customer)
customers/nordlicht/    ← profile.json: name, locale, vocabulary, roles, priorities, labels, brand
src/                    ← generic: never mentions tools, wholesale or Nordlicht
```

The profile holds:
- **Vocabulary**: what this customer calls things ("Kunden" vs "patients", "suppliers" vs "vendors"), plain-language names for accounts.
- **Roles**: who sees what (from `summary.users`, extendable).
- **Decision priorities**: the rules that sort and group questions (tax risk first; which accounts or amounts matter for this business).
- **Locale and currency**: DE/EN, number formats (1.234,56 €).
- **Light brand**: logo, accent colour.
- **Unknown decision types render with a generic fallback**, so a new engine output never breaks the screen.

Prep for the live session: before the walkthrough, create two practice profiles yourself (e.g. a Munich SaaS startup and a dental practice) and time how long a new one takes. Have a one-liner ready: `npm run new-customer <name>`. Their test is "work with you, live", so being fast, calm and visibly directing an agent while doing it is the point.

---

## 6. Ranked moves to stand out

1. **Lead the walkthrough with the data findings**, not the UI. "168 questions are 10 decisions, and the most important one has no amount." Nobody else will open with that.
2. **"Found while checking"**: show the 4 silent overpayments and the 17 future-dated payments. Proves you read the data and that the product doesn't blindly trust the engine.
3. **One lineage panel that opens every number**, demoed on the open-receivables figure.
4. **Decide once, apply to 37**: the classification rule moment.
5. **Effect before you commit**: every option shows the before/after on the books.
6. **Profile, not fork**, rehearsed live.
7. **Honest failure**: load-03 on the timeline.
8. **The agent log as a craft piece**: what you delegated, what you kept, the 3 to 5 times an agent got it wrong (e.g. trusted `amount_affected`, invented a country, used float maths for money) and how you caught it with tests.

---

## 7. Deliverables and how to make each one count

| Deliverable | Plan |
|---|---|
| **Customer document** (written first) | Amazon-style PR/FAQ (the CTO is ex-Amazon), 1 to 2 pages: a dated press release written as if the feature has launched, a customer quote from the finance lead, then a customer FAQ, then a short internal FAQ (what's hard, what we left out, how we'd know it worked). Headline: "Nordlicht moves its books to the new system in a day, and can show anyone where every number came from." FAQ by role: "What did the system decide without me?", "What happens if a load fails?", "Can my tax advisor see our customers' bank details?", "Why is this invoice marked overdue?" Write this before code and keep it honest to what you build. |
| **Working front end** | Vite + React 19 + TypeScript + Vitest, on Werner's design system (section 4b), no Tailwind. Reads `engine-output/` through a typed adapter that mimics endpoints. One command: `npm run demo`. Money in decimal strings or integer cents, never floats. |
| **Tests** | Unit: totals reconcile with `summary.json`, grouping turns 168 into the expected groups, priority order puts VAT first, lineage of open receivables adds up, profile swap changes vocabulary. One Playwright test of the journey (login → decide → sign off). Tests are also your "how I caught the agent" evidence. |
| **Design rationale** | Journey, key screens, why. Include **what you tried and rejected** (e.g. sorting by amount; a confidence gauge; separate apps per role; chat *instead of* screens, which became the guide layered over the screens) and how a new customer gets their version. |
| **Agent log** | Start it now. Keep Claude Code transcripts. Record: the split (data analysis agent, adapter + tests agent, UI per screen), the context you gave (this PLAN, the profile schema, the design principles), what they got wrong and the catch. |
| **Screen recording** | ≤ 5 min, finance lead from first login to sign-off. Script it: sign in as finance lead + the arrival replay (40s) → VAT decision (60s) → classification batch (40s) → batch the trivia (20s) → open a number (60s) → found while checking (30s) → hand to tax advisor and sign off (40s). |
| **What you'd measure** | Frame it around their chain (signed → live → paying) and their own measures: **time to live**, **override rate per tier** (are suggestions trusted, and are the thresholds right?), **FDE hours per migration** (does the profile replace custom work?), "customers complete more of the journey on their own and need less help". Then: time to sign-off (first login → sign-off); decisions per session and time per decision; share of decisions accepted as suggested vs changed (calibrates the engine); lineage opens per user before sign-off (trust behaviour) and tax-advisor questions back to the finance lead (should fall); support tickets / e-mails during migration; post-migration corrections in the first VAT return (the real trust metric); time to onboard a new customer profile. |
| **Left out, and why** | Real auth, editing invoices, multi-user collaboration, comments, a full tax-advisor app, mobile, a backend. Say it plainly. |

---

## 8. Time plan (2.5 days)

**Day 0 (½ day): think, don't build**
- Answer the open questions below. Write the PR/FAQ. Sketch the 5 screens on paper or in code-first low-fi.
- Write the profile schema and the decision-grouping rules (this is yours, not the agent's).
- Start the agent log.

**Day 1: the spine**
- Agent A: typed data adapter + reconciliation tests (totals, balance, open items). You review the money maths.
- Agent B: decision grouping + priority engine + tests. You define the rules.
- You: design system basics (type, spacing, table, panel), arrival screen, lineage panel.

**Day 2: the heart**
- Decisions screen with effect preview, batch, undo. "Found while checking".
- Role lenses (tax advisor, MD) via profile. Privacy masking.
- Sign-off / hand-over.

**Day 3 (½ to 1 day): finish and explain**
- Second profile to prove "next customer". Playwright journey test. Clean checkout test.
- Recording, rationale, metrics, agent log, "left out".
- Rehearse the live new-customer session twice, timed.

---

## 9. Risks

- **Scope creep into a full accounting app.** Guard: 5 screens + 1 panel.
- **Agent writes plausible but wrong money logic.** Guard: reconciliation tests against `summary.json` from day 1.
- **Domain errors in front of accountants** (VAT rules). Guard: phrase findings as questions ("this zero rate needs a valid VAT id"), not legal advice. Check the intra-community rule wording before the recording.
- **Live session nerves.** Guard: rehearse the profile swap twice.

---

## 10. Open questions for Werner

See the chat. Answers will change sections 3, 4 and 5.
