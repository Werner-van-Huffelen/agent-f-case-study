# PRD: the migration experience

| | |
|---|---|
| **Owner** | Werner |
| **Status** | Draft 1, 26 November 2026. Nothing built yet. |
| **Customer** | Nordlicht Werkzeuge GmbH (first customer); any next customer through a profile |
| **Related** | [Customer document (PR/FAQ)](customer-document.md) · [Decision log](decision-log.md) · [Agent framework](agents/framework.md) · [Plan of attack](../PLAN.md) |

The PR/FAQ says what the customer gets. This PRD says what we build to deliver it: every feature, its requirements and how we know it's done, plus the major decisions behind them. The decision log has every decision in full. This document keeps the ones that shape the product.

**How to keep it current:** when a feature is added, changed or cut, update its row in the feature list and its section, and add a line to the change log at the bottom. When a major decision is made, add it to section 7 and to the decision log. When it changes the journey or a key screen, update the [design rationale](design-rationale.md) too.

---

## 1. Problem

**When a company moves its history into a new accounting system, the work happens out of sight. The customer is then asked to stand behind books they didn't see arrive, can't explain and can't defend to their tax advisor, while the few questions only they can answer are buried among many that don't matter.**

The engine has already done the work; what fails is the customer's experience of it. The data arrives somewhere they can't see, numbers appear without a source, their questions are buried and unordered (Nordlicht's riskiest, €81,700 booked as tax-free without a valid VAT id, has no amount and would sort last), and what the engine missed goes unmentioned. The finance lead signs off books they can't explain, the tax advisor finds the problems in the first VAT return, and Agent F loses the customer's trust at the very first touchpoint.

## 2. Product vision

*Where we're heading. This is current thinking and will change as we learn.*

Four things the customer should be able to say about the product:

**1. "I can trust it from the first minute."**
Trust is won or lost in the first session, so the product earns it before it asks for anything.
- It shows before it asks: the books arrive on screen before the customer answers a single question (F1).
- Every number can be opened down to its source (F7), and failures and gaps are shown, not hidden (F1, F5, F14).
- It never invents anything: a missing value is "unknown", and the guide never writes a figure it can't open (F9).

**2. "It understands my business and what I'm trying to achieve."**
The customer isn't trying to finish an import; they're trying to run their business on books they can stand behind.
- It speaks the customer's language: their words, their people and roles, their chart of accounts (F13).
- It knows the real goal: books ready for the first VAT return and the first month-end close, not "import done" (F10).
- It explains why a question matters for this company, not just what the question is (F4, F9).

**3. "It spends my time only on what matters, and leaves the decisions to me."**
The engine does the routine work. The customer makes the calls only they can make, and nothing changes without them.
- It orders questions by consequence, tax first, and asks only what only the customer can answer (F4).
- One answer covers many invoices, and the safe ones are accepted in one step (F4).
- Every decision shows its effect on the books before it's confirmed, and can be undone until sign-off (F4).
- Nothing below 80 % confidence is booked silently, and sign-off is an explicit act by a named person (F10).
- It can be paused, skipped and resumed at any point, and each role sees only as much as it needs (F1, F11).

**4. "It learns from my decisions."**
Every answer the customer gives makes the next one easier. A decision isn't a one-off: it becomes a rule the product keeps applying.
- One answer applies to every invoice it fits: deciding how "Beratung Digitalisierung" is booked settles all 37 at once (F4).
- The product says what it learned, and the customer can see and change it: "This will also apply to future invoices with this description." It never learns silently (F4).
- How often customers change a suggestion, per type of question, shows the engine where its confidence thresholds are wrong (section 6).
- *In this case:* applying one answer to all matching invoices and showing the rule are built. Applying rules to invoices that arrive after go-live, and feeding overrides back to the engine, are described but not built.

**How it's used:** every feature should serve at least one of these four. A feature that serves none is a candidate to cut, and a trade-off between features is settled by which one serves them better.

## 3. Goals and non-goals

**Goals**

Each goal makes one point of the vision (section 2) concrete enough to build and check.

| Vision point | Goal | Checked by | Features |
|---|---|---|---|
| **1. Trust from the first minute** | G1. In the first session, before any question is asked, the customer has seen what arrived, what failed and was retried, and that the books balance. | e2e test of the onboarding; onboarding completion | F1 |
| | G2. Every number on screen opens down to the row of the old export it came from, with who decided it and how sure the system was. Failures, gaps and uncertainty are shown, never hidden or guessed. | Lineage tests; lineage opens before sign-off | F5, F7, F14 |
| **2. Understands my business** | G3. Every question is in the customer's own words and says why it matters for this company, not only what it is. | Copy review; how often customers ask the guide "why?" | F4, F9, F13 |
| | G4. Sign-off means the books are ready for the first VAT return and the first month-end close, not that the import has run. | Sign-off checks; corrections in the first VAT return | F10 |
| | G5. A new customer gets their own version from a settings file (their profile), without changing the code: the screens adapt to their data, words, people and priorities. | Second-profile tests; setup time in rehearsal | F13 |
| **3. My time, my decisions** | G6. The finance lead gets from first login to sign-off on their own, and the 168 questions feel like a short job: grouped, ordered by consequence, answered once where one answer fits many. | Time to sign-off; decisions per session | F1, F4 |
| | G7. Nothing changes without the customer: every decision shows its effect before it's confirmed and can be undone until sign-off; nothing below 80 % confidence is booked silently. | Decision tests; share of suggestions changed | F4, F10 |
| **4. Learns from my decisions** | G8. An answer that fits many invoices becomes a rule the customer can see and change, and no rule is applied without them seeing it. | Rule tests; rules changed after they were made | F4 |

**Stretch goals: any company, not just the next one**

G5 covers a second customer that looks like Nordlicht. The stretch is that the product works for any company Agent F signs, with no code change, only a profile and that company's engine output.
- **Any business model.** A SaaS company with subscriptions and USD customers, a hardware startup, a Mittelstand manufacturer, a practice or agency. Nothing in `src/` assumes invoices of goods, wholesale or a German customer base.
- **Any engine output.** Decision types, partner types or fields the product hasn't seen yet still render, through a generic fallback, instead of breaking a screen. Missing optional data (no bank file yet, no corrections) leaves out that part of the journey rather than showing an empty or wrong figure.
- **Any chart of accounts, currency and language.** SKR04 and SKR03 at least; account names, currencies, number formats and UI language (EN and DE first) come from the profile.
- **Any team.** Roles and who sees what come from the profile, not a fixed list of three: a company with an outside accountant, two finance people or a controller as well as a tax advisor.
- **Any priorities.** The order of consequence (tax first) is a default that a profile can adjust, for example for a company where deferred revenue matters more than VAT ids.
- **Fast to set up.** Setting up a new company's version is quick for the Forward Deployed Engineer. No fixed target; the time is measured in rehearsal (see F13 and section 6).

Proof for the case: two practice profiles beyond Nordlicht (a SaaS startup and one very different business), each with engine output that differs in shape, both running from the same `src/` with the same tests.

**Non-goals (this version):** uploading files to a server (a file attached in the review is read in the browser only, decision #177), editing invoices, comments between users, a DATEV export, real authentication, a backend, mobile layouts, a full tax-advisor app, a language model behind the guide.

## 4. Users

| Role | Knows | Needs | Access |
|---|---|---|---|
| **Finance lead** (primary) | The business, not accounting | What arrived, which questions matter, confidence to sign off | Everything; makes all decisions |
| **Tax advisor** | Accounting, SKR04, VAT | To trace and check any figure | Books, postings and lineage, read-only; no contact or bank details |
| **Managing director** | The outcome | "Did it work? Does anything need me?" | Overview and totals only |

## 5. Constraints from the brief

- Use only the provided engine output. Nothing is sent to an outside service: the data contains names, e-mail addresses and IBANs.
- Runs from a clean checkout with one documented command (`npm run demo`) against `engine-output/`. Tests included.
- One repository. 2–3 days. A smaller product that is finished and explained beats a larger one.
- Money is handled as decimal strings or integer cents, never floats.

## 6. Success metrics

| Metric | Vision point | Why it matters |
|---|---|---|
| Share of customers who finish the onboarding, and where the rest stop | 1 | Activation: the measure the role is asked to own |
| Lineage opens per user before sign-off | 1 | Trust behaviour: do people check before they sign? |
| How often customers ask the guide "why?" or "what does this mean?" | 2 | Should fall as the wording fits the business better |
| Corrections needed in the first VAT return | 2 | The real test of a migration |
| Hours to set up a new customer profile | 2 | Replaces custom work by the Forward Deployed Engineer |
| Time from first login to sign-off | 3 | Agent F's "time to live" |
| Share of suggestions accepted as they are, per tier | 3 | Agent F's own "override rate per tier": are the thresholds right? |
| Questions the tax advisor sends back after hand-over | 3 | Should fall: the finance lead's decisions hold up |
| Share of invoices settled by a rule rather than one by one, and rules changed after they were made | 4 | Is the product learning, and learning the right things? |
| How easy the migration felt: a score from 1 (very hard) to 10 (very easy), asked once after the last answer (decision 225) | 1 | Success rate from the customer's side: the average, and the share who give 8 or more |
| Completion rate: the share of customers who answer every question, and who sign off | 1 | The other half of success: did they get to the end, and where do the rest stop? |

---

## 7. Major decisions

The ones that shape the product. Numbers refer to the [decision log](decision-log.md).

| # | Decision | Consequence for the product |
|---|---|---|
| 2 | Order questions by consequence (tax, money, housekeeping, safe to accept), not by count or the engine's amount | F4. The VAT-id question, which the engine gives no amount, comes first. |
| 4 | Three-pane layout with a right-hand panel and a command palette, after the Dribbble reference | F7 and F8; the overall shell |
| 5 | Build on Werner's own design system | F16 has to happen before any screen |
| 6 | No upload screen; an arrival replay with a loading state instead | F1, step 1 |
| 7, 8 | Customer document as a PR/FAQ, written first | Every promise in it maps to a feature below |
| 10 | Add a conversational guide, layered over the screens, not instead of them | F9 |
| 11 | The guide is scripted on local data; a model comes later | F9 has one `nextTurn(state)` interface a model can replace |
| 12 | Customer document kept to two pages | |
| 13 | Keep a PRD next to the PR/FAQ | This document |
| 16 | A framework for the building agents, set up before any code | Features are built in waves by agent, each passing five gates ([framework](agents/framework.md)) |
| 19 | The onboarding on first open is the first touchpoint for most customers, and the moment we have to earn their trust from the first minute: it follows the brief's four steps (watch the books arrive, understand what happened, decide, show where a number came from) | F1, which leads into F4, F7, F9 and F10 (F2, F3 and F17 merged into F1, #20) |
| 30 | Customers can ask for their own view in their own words | F18, built on a deterministic parser now, a model later, like the guide |
| 14 | Stretch goal: the product works for any company, not just the next one | F13 has to generalise beyond vocabulary: unknown decision types, other charts of accounts, roles and priorities from the profile |

---

## 7b. What changed since the first drafts

The customer document (PR/FAQ, draft 4) and this PRD's draft 1 were written on 26 November, before any code. Building, and walking through each screen, changed these things. The promise stayed the same: watch the books arrive, decide only what is yours, open any number, hand it over.

| Area | First drafts | Now | Decisions |
|---|---|---|---|
| **First screen** | A replay of the loads, then a separate home screen to "understand what happened" | A sign-in page (any e-mail and password; the role comes from the address), then a full-page onboarding: the records found, the key figures, connect your e-mail, and a last screen with only what is still open. Home is the overview and the app opens there every time | 92, 141–148, 182, 199–202 |
| **The guide** | A scripted guide panel beside every screen | The review is one conversation (A2UI): briefing on top, one question at a time, answers as buttons above the chatbox. Other screens get **Search and filter**, an overlay that searches and filters from a sentence or a ready-made search, opens screens on "go to …" and reads an attached CSV (decision 205); it is the one search, opened from the page header or ⌘K (decision 208) | 115, 116, 118, 120–122, 129, 205 |
| **Order of questions** | Tiers: tax, money, housekeeping | Tiers stay, and every question also gets an urgency score (consequence 40, money 30, unblocks 15, quick 15) and a label: Do now, Next, Can wait | 65, 66, 69, 132 |
| **Answering** | Choices on a decision screen, effect shown before confirming | The suggested answer records at once and can be undone; a typed or other answer shows its effect, then Confirm. "What changes in my books?" explains, never repeats | 121, 122, 128 |
| **Hand-over** | The tax advisor sees the same books, read-only | Sign-off asks first and never blocks. The tax advisor gets a finished hand-over: an audit report with what was left open first, then VAT, then the rest | 89, 123–126 |
| **Layout** | Three panes with a top bar after the Dribbble reference | Each page has its own header inside one white content card, a collapsible sidebar with generic ERP sections, and the books screens (invoices, bank, accounts, customers, suppliers, VAT) | 85, 98, 101, 117, 119 |
| **Copy** | Plain language for the finance lead | Measured: about 80 words a screen (210 on home), plain enough for a reader without a finance background, standard finance terms kept. Fewer words, more visuals: badges, bars, colour with its word | 90, 104, 105, 133, 134, 143 |
| **Company check** | Not in the drafts | A Settings page with two tabs: Company (company details, language, the people with their roles, Add person) and Connections (e-mail, and the bank through a demo Plaid flow). It left home and the onboarding | 38, 145, 200, 216–221, 229, 230 |
| **Language** | English, a German switch an open question | German for the whole UI, switched live in Settings; Werner still reviews the German copy | 154, 218 |
| **How we built it** | A fresh lead session per wave, four gated waves | One long lead session; wave 3 grew into a queue of about 27 items from Werner's walkthroughs. From 28 Nov, parallel sessions took parts of the work (UI refinement, the end-to-end tests, the customer document, the walkthrough and the application video), each in its own files | 99–130, 208, 209, 250 |
| **Bank** | Bank lines as a list | Plain names for a role that may see bank details; a row opens its lineage; Find a match puts the payment and its candidates side by side | 239 and the bank decisions around it |
| **End of the review** | Sign-off as the last step | A celebration after the last answer, then one ease question (1–10) that feeds the PRD's ease metric, then sign-off | 225 |
| **Sharing it** | Not in the drafts | Live at agent-f-migration.vercel.app, built files only | 249 |

**Promised but not built**
- Learned rules now show in the review's Your changes tab (decision #176), but they apply to the next import only: there is no next import in this version (vision point 4).
- A language model behind the guide and the views: both are scripted on local data, behind one interface a model can replace (decisions 11, 30).

The feature statuses in section 8 were updated on 30 Nov.

---

## 8. Features

Priority: **Must** = in the recording and the walkthrough · **Should** = built if time allows · **Could** = described only.
Status: Planned · In progress · Built · Cut. F2, F3 and F17 are no longer used: they were merged into F1 (decision #20); the other numbers are unchanged so references stay valid.

| ID | Feature | Priority | Status | PR/FAQ promise |
|---|---|---|---|---|
| F1 | Onboarding on first open: welcome, watch the books arrive, understand what happened, then on into F4, F7 and F10 | Must | Built | From the first login to sign-off; watch the books arrive; checks on the first screen |
| F4 | Decisions | Must | Built | Make only the decisions that are yours; undo |
| F5 | Found while checking | Must | Built | Things the engine didn't ask |
| F6 | Books | Should | Built | |
| F7 | Lineage panel and `Amount` | Must | Built | Open any number |
| F8 | Command palette (⌘K) | Should | Built (as Search and filter, ⌘K; decision #208) | Open any number |
| F9 | The guide | Must | Built (as the review conversation; decision #116) | A guide walks you through it |
| F10 | Hand over and sign off | Must | Built | Hand it over |
| F11 | Role lenses | Should | Skipped for this version (decision #168) | Same books in accounting terms; one answer for the MD |
| F12 | Privacy masking | Must | Built | Tax advisor doesn't see bank details |
| F13 | Customer profile and new-customer command | Must | Built | Every new customer gets their own version from a settings file |
| F14 | States: loading, failed, provisional, missing, no access | Must | Planned | Failed, loading or missing |
| F15 | Data adapter and reconciliation tests | Must | Built | |
| F16 | Design system: theming and neutralising | Must | Built | |
| F18 | Ask for your own view | Should | Built (in Search and filter) | |

### F1. Onboarding on first open
The first touchpoint for most customers, and the moment we have to earn their trust from the first minute. It happens once, but it decides whether they trust everything after it. The brief describes the moment customers lose trust and what a good migration feels like instead: *the customer watches their books arrive, understands what happened, decides what only they can decide, and can show anyone where a number came from.* The onboarding is those four steps, in that order, the first time someone opens the product. It is a journey through the customer's own books, not a settings form: the customer sees their data before they're asked anything.

The guide (F9) leads it; every step is also a screen the customer can use without the guide. Steps 0 to 2 are specified here; steps 3 to 5 use the Decisions (F4), lineage (F7) and hand-over (F10) features.

| Step | What happens | Specified in |
|---|---|---|
| 0. Sign in | E-mail and password, in the onboarding's look. A demo: any credentials work; a team member's address signs in as them, any other as the finance lead (decision #182) | F1, below |
| 1. Your books are in | The replay of the four loads, the failed one included, then an overview of what came over | F1, below |
| 2. Understand what happened | What arrived and how sure the system is, then a quick check of the key figures; connect e-mail and bank for what comes next (decisions #199, #217) | F1, below |
| 3. Decide what only you can decide | The 11 groups in order, tax first. Answer, or leave one for later. | F4, F9 |
| 4. Show where a number came from | The customer opens one figure, the open receivables, and follows it down to a row of the old export. Once done, they know every number works this way. | F7 |
| 5. Hand it over | Invite the tax advisor; sign off when ready. | F10 |

**Step 0. Welcome**
- No real authentication. "Welcome, Nordlicht Werkzeuge", then a choice of role from `summary.users`, each with one line on what it can see.
- The choice is remembered; a reload goes straight back to where the person was. "Switch role" sits in the account menu.

**Step 1. Your books are in** (the loading state, then the import overview)
- A replay of the migration driven only by `summary.loads` and `summary.counts`. Nothing is invented for the animation.
- Steps: export received (1,877 rows, 72 duplicates, 1,770 invoices, 161 partners) → October update (17 corrected) → bank statement **stopped after 811 rows, nothing booked** → retried (1,329 of 1,362 matched) → checks (€24,929,183.08 on both sides).
- The failed load stays visible in the error colour after the retry.
- **Onboarding overlay** (decision 146), over home on the first visit of whoever decides: welcome; the records found, counted up while the loads play; key figures (Looks alright, or Something seems off as a note for the tax advisor); company details (currency, language that switches the whole UI, the people); You are all set, with the things to review and Start review or Skip for now.
- After the replay, an **import overview**, which is also **home** from then on (Home in the sidebar, and where the app opens; decision 145), under "Welcome, <first name>" with no button or search in the header (decision 144). In order: **key figures** (your company details, Looks right or Change, with a thank-you after saving; debits and credits, each marked Balanced and opening its lineage; open receivables, provisional while questions are open, and open payables, each opening its list on Invoices); **what came over**, one row per kind of record grouped as in the sidebar, with columns for came over, duplicates, corrected, with questions and a "ready" bar (the share with no open question), and the engine's details as chips (FX rate of the previous day, gross ≠ net + VAT, matched and unmatched payments, missing country, invalid VAT id, the load that ran twice). The invoice export carries the engine's totals for rows read, duplicates and rejects, because the engine does not split them by kind; Above it, **what's next?**: four numbered steps, each with why and a button, the step to do now in coral (review your books, with Start review; check what we spotted, which opens the findings in place; check your VAT figures; sign off and hand over; decisions 142, 145). Every figure comes from the data and each opens its list or lineage.
- The one coral button starts on the Do now questions. The tax advisor sees the full counts and file names; the managing director doesn't come to this step.
- About 8–10 s. Skip button. `prefers-reduced-motion` shows the end state at once. It plays once; a "replay" link stays on the timeline.
- A load with `status: "running"` shows as in progress; a slow API call shows a skeleton.

**Step 2. Understand what happened**
- In plain language: what was read, removed, corrected and retried; the load timeline (static, clickable); how sure (rule / model / person split as a bar); "books balance" with the figures; and "what needs you" (11 groups: Tax 3 · Bookings 3 · Payments 3 · Housekeeping 1 · Safe to accept 1). Every figure opens the lineage panel (F7).
- Then a quick check, each with a ready answer so "yes, that's right" is one click: "Is this you?" (company name, chart of accounts, currency, migration start), "Here's who I found" (the people and roles from `summary.json`, invite now or later), and the language.
- After the onboarding, this screen stays as the home screen ("Your books have arrived").

**Rules**
- **Data first, questions second.** Nothing is asked before step 2, after the customer has seen their books.
- **The customer can confirm, not configure.** They can correct company details, invite people and pick a language. They can't change permissions beyond the preset roles, which sections exist (the data decides) or move tax questions down the list.
- **A correction is a finding.** If the customer says a detail is wrong, it's recorded and shown to the tax advisor, not silently changed.
- **Resumable.** Progress shows in the sidebar ("Getting started 3 of 5"). Leaving and coming back continues where they stopped. Any step can be skipped and done later.
- **Per role.** The tax advisor's onboarding is steps 1, 2 and 4 (arrive, check, trace), with the file and row counts in full and no decisions. The managing director's is one screen: did it work, does anything need me.
- **The same for any company.** The steps are fixed; what's in them comes from the engine output and the profile. A company with no bank file skips that part of the replay; a company with other question types sees those groups in step 3.

**Done when**
- Every figure in the replay and on the home screen matches `summary.json` in a test, and open items add up to the receivables and payables balances.
- Reduced motion is respected.
- A first-time finance lead goes from welcome to sign-off in the e2e test; leaving at step 3 and reloading continues at step 3.
- Each role lands in its own onboarding, and the walkthrough can switch roles in two clicks; the tax advisor's and MD's have no decide buttons.
- A second profile with differently shaped engine output gets the same steps with different content.

### F4. Decisions
The heart of the product.
- **Grouping:** the 168 questions become 11 groups by root cause. The 89 classifications group by description (3 descriptions).
- **Order:** by consequence. Tier 3 (tax, master data) first, then tier 2 (classification, money), then housekeeping, then tier 1 (safe to accept). Each group says why it's where it is.
- **Urgency (decision #65).** Every question gets a score and a label; the review runs Do now, then Next, then Can wait, with the tiers in order within each label (decision #222):
  - **Score** = consequence (0–40, per kind: VAT possibly owed 40, missing country 32, payments 28, malformed domestic VAT id and classification 20, duplicate partner 12, rounding 4) + money at risk (0–30, log scale up to €100k: how much of what is owed to the tax office, customers or suppliers could change if the answer were wrong; for VAT questions the VAT itself, for a classification only its VAT effect) + unblocks others (0–15) + quick to check (0–15, from effort minutes per type, divided over a batch).
  - **Labels:** Do now (60 and up), Next (40–59), Can wait (below 40; decision #213), plus a "quick" tag for batches.
  - **Dependencies are a hard rule:** a question about a partner's master data comes before every question on that partner's records, whatever the scores; the blocked question says what it's waiting on.
  - **Every label shows its top two reasons.** Weights, points, thresholds and effort estimates live in the rules, so a profile can change them; effort estimates get calibrated with the time-per-decision metric.
  - Tier order: Tax, Payments, Bookings, Housekeeping, Safe to accept (payments change what is owed, as the customer document promises).
- **The review is one conversation (decision #116, Q15).** `#/decisions` is a thread led by a scripted agent (no model), in the white content card, about 720px wide. The agent speaks in short sentences; cards inside the thread carry the facts and the answer controls. The screen and the guide no longer repeat each other, and the guide panel does not open on the review pages ("Ask your guide" in the header focuses the thread's composer).
  - **Opening:** a briefing with Do now, Next and Can wait: open questions, money at risk (an `Amount`), about how many minutes, and the one coral Start button. A returning person also gets the answers so far behind a toggle, each with Undo.
  - **One-go offers:** only where every open question of a group (or of several groups of the same kind) has the same suggested answer from the data, and that answer needs nothing typed or picked. The offer says how many questions share it, where it comes from and what it changes. Accepting records one decision per question; "One by one" walks them.
  - **One question at a time:** after the offers, one card per question in the exact order of the urgency groups; a group that takes one answer for all of it is one card. A card shows urgency and category, the subject (payment, invoice or partner), the suggestion from the data (Q10) with its source row and the records behind it, what it changes in the books, and the answer buttons. An answer that needs a record picked, a typed VAT id or country, or the simulated e-mail to the customer (Q7) opens a picker or composer in the thread; Confirm waits for the pick or a valid value. Another answer shows its effect and asks to confirm.
  - **Answered turns** collapse to the readable row of Q14 with Undo (until sign-off). A question can be left for later and comes back at the end. After the last question the agent says what is done and leads to the hand-over with the screen's one coral button.
  - **Typed questions** in a composer at the bottom answer a fixed set from the data: why this comes first, why this suggestion (with the source rows), what changes in my books, skip, and what is left. Anything else gets a line listing these. Nothing is invented and no figure is typed into code.
  - **A2UI v1.0.** The agent is pure functions (`src/screens/review/agent`) that emit `createSurface`, `updateComponents` and `updateDataModel`, one surface per turn. A custom catalog (`src/screens/review/catalog`) maps Stack, Text, Fold, Actions, Briefing, QuestionCard, AnswerPreview, RecordPicker, Composer, EvidenceList, EffectCard, AnsweredItem and BatchOffer to design system components. Every button is an A2UI action; the thread's controller maps it to the app's actions (decide, undo, ask the customer, withdraw) and then asks the agent for its next turn.
  - **Files in the chatbox (decisions #173, #177):** a CSV of customers, suppliers or invoices is read in the browser; a card shows the new rows (those already in the books left out) and adds them to the right list. A PDF or photo gets an example reading marked Demo. Added records show under their list as "Added by you", outside the totals. Nothing is uploaded.
  - **Your changes (decision #176):** a second tab beside the conversation lists every answer (Undo, Change), the rules made from answers (Remove) and the records added from files (Remove), with the counts on top.
  - **Roles:** only roles that can decide get the thread. The tax advisor keeps the read-only decision record. Masking (F12) and bank-detail permissions apply inside the cards.
  - **Keyboard and screen readers:** the thread is a polite live region, focus moves to the first control of each new turn, and it works with the sidebar collapsed and at narrow widths.
- **Detail (the decision record):** the question in plain language, the evidence (invoice, transaction, partner, source row), what was answered and by whom, and "applies to N invoices" with the list.
- **Effect before commit:** every answer shows the effect on the books, before and after, before it is confirmed.
- **Batch:** rounding (24), €10 overpayments (18) and the payments no invoice matches (25) are one-go offers when the data suggests the same answer for all; classification is one card per description.
- **Undo:** every decision records who, when and what changed, and can be changed until sign-off.
- Figures that depend on an open decision are marked provisional (F14).
- **Done when:** a test shows 168 questions become the expected 11 groups with VAT first; batch and undo work; the decision log shows author and time.

### F5. Found while checking
Things the engine didn't raise, shown as their own group:
- 4 overpayments (about €4.4k) on invoices corrected downward after payment.
- 17 bank transactions dated after the statement was loaded, which mark invoices as paid.
- Three decisions (D0109, D0123, D0143) about USD invoices whose amounts are labelled EUR.
- Open receivables (€5,216,558.36) leave out €560,940.33 of open credit notes.
- **Done when:** each item is detected from the data by code (not hard-coded) and covered by a test.

### F6. Books
- Invoices and bank transactions, filterable; accounts with balances. Every amount opens lineage.
- Invoices without a payment found say "no payment found yet", not "overdue".
- **Done when:** totals per view match `summary.json`.

### F7. Lineage panel and `Amount`
One component, used everywhere.
- Path: total → breakdown → records → postings → source (file, row, load) → versions → decided by and confidence.
- Tabs: Where from · Postings · Versions · Who decided. A breadcrumb shows the path.
- Shows the line "the model saw only the description and supplier category".
- `Amount` always shows the currency, formats by locale and opens lineage. No amount is rendered any other way.
- **Demo moment:** open receivables €5,216,558.36 opens into the open invoices behind it, and shows that €560,940.33 of open credit notes are not included (decision log C6).
- **Done when:** the open-receivables lineage adds up in a test; it opens with the keyboard.

### F8. Command palette (⌘K)
- Type an invoice number, a partner name or an account number. Tabs: All · Invoices · Partners · Accounts · Decisions. Keyboard hints.
- **Done when:** any invoice, partner or account can be reached without the mouse.

### F9. The guide
A conversation docked beside the screens, like Claude's side panel. On the review pages the conversation is the review itself (see F4) and the panel does not open there.
- Opens after the arrival replay; collapses to a bar while the customer works in the screens.
- Works at the level of the 11 groups, in the recommended order.
- Decisions are made through option buttons from `decisions.json`, with the effect shown before confirming. Free text is for "why?" only.
- Every number is an `Amount`; the guide never writes a figure as text.
- Answers in the guide update the screens, and the other way round.
- Scripted: `nextTurn(state) → message + options`, generated from `decisions.json`, the grouping rules and templates in the profile. Nothing leaves the machine.
- The design rationale shows where a model plugs in and what it would and wouldn't see.
- **Done when:** a test runs the script from start to sign-off; a decision made in the guide shows on the Decisions screen.

### F10. Hand over and sign off
- Readiness: open decisions, what was deliberately left open (e.g. unmatched receipts), known issues.
- Invite the tax advisor (read-only). A sign-off summary: what the engine decided, what you decided, what's still open and why.
- The end state is "ready for the first VAT return", not "import done".
- **Done when:** sign-off is blocked while tax questions are open and records who signed.

### F11. Role lenses
Same data, different level of detail, set in the profile.
- Tax advisor: account-first, SKR04 numbers, debit and credit, the decision log; no decide buttons.
- Managing director: one screen, "Did it work? Does anything need you?"
- Finance lead: plain language, account names before numbers ("Consulting fees (6825)").
- **Done when:** switching role changes the view without changing a number.

### F12. Privacy masking
- IBANs and e-mail addresses masked by default; the finance lead can show them on demand.
- The tax advisor never sees contact or bank details; the MD sees totals only.
- - *Known limitation in this case:* there is no backend, so the full engine output is in the browser for every role; masking hides it on screen but doesn't remove it. A real API filters by role on the server (decision #41).
**Done when:** a test confirms no IBAN reaches the tax advisor or MD views.

### F13. Customer profile and new-customer command
- `customers/<name>/profile.json`: name, logo and accent, locale and currency, roles, vocabulary (the string table for `t()`), decision priorities, guide templates.
- `src/` never mentions tools, wholesale or Nordlicht.
- Unknown decision types render with a generic fallback.
- `npm run new-customer <name>` creates a profile to start from.
- Stretch (section 3): roles, priorities, chart of accounts and language all come from the profile, and missing parts of an engine output leave out that part of the journey.
- **Done when:** a second profile changes vocabulary, accent and priorities with no code change, in a test; setting one up is rehearsed and timed.

### F14. States
Designed on purpose, across all screens:
- Still loading (a load in progress, a slow call).
- Failed load (nothing booked, safe to retry).
- Provisional (a figure with an open decision behind it).
- Missing data ("unknown", never a guess; e.g. partner K00018's country).
- No access (no decide buttons for the tax advisor).
- **Done when:** each state can be shown in the app and has a test or a story.

### F15. Data adapter and reconciliation tests
- A typed adapter reads `engine-output/` as if it were API endpoints.
- Tests: totals match `summary.json`, debits equal credits, open items add up, grouping, priority order, lineage sums, profile swap.
- One end-to-end test of the journey: sign in → decide → sign off.
- **Done when:** `npm test` passes from a clean checkout.

### F16. Design system: theming and neutralising
Before any screen:
- Move the 826 hard-coded colours to CSS variables generated from `design-tokens.ts`.
- Rename the `galvany-` prefix to `ds-`; remove the logo and the `features/` folder; copy only `src/components` and `src/styles`.
- Settle the font (open font such as Inter, unless licensed).
- A small `t()` reading strings from the profile.
- Build the missing components: Tabs, SlideoutPanel, CommandPalette, Breadcrumb, Alert, Timeline, Modal, Checkbox, Tooltip, EmptyState, Skeleton, Amount.
- **Done when:** no hex values are left in component CSS, and a profile accent changes the UI.

---

### F18. Ask for your own view
The customer asks in their own words for what they want to see, and the product builds that view: *"invoices from partner K00059 between 1 March and 30 June over €5,000"*. Serves vision points 2 and 3: it works in the customer's terms, and it gets them to the answer without clicking through filters.

**What it understands**
- **What:** invoices, credit notes, payments, bookings, questions, customers and suppliers.
- **Who:** a customer or supplier by name, forgiving of spelling and legal form ("Schneider" finds partner K00059).
- **When:** dates, months, quarters and ranges ("Q3", "since September", "between 1 March and 30 June").
- **How much:** over, under or between an amount, in the invoice's currency.
- **State:** open, paid, no payment found, corrected, waiting on a question; account; decided by (rule, model, person); confidence.
- Words in English and German, and the customer's own words from the profile ("vendors", "Lieferanten").

**How it behaves**
- **It shows how it understood you.** The sentence turns into filters you can see and edit: *Supplier: partner K00059 · 1 Mar – 30 Jun 2026 · over €5,000*. Change one and the view updates.
- **It doesn't guess.** A word it doesn't understand is named ("I didn't understand 'big ones'"); a name that fits two partners asks which one.
- **The result is ordinary product:** a table with a count and a total, every amount an `Amount` that opens its lineage (F7). An empty result says what was searched and which filter to loosen.
- **Save it.** A view can be saved and shows in the sidebar under "My views", per person.
- **Permissions still apply.** The tax advisor never sees bank or contact details in a view; the managing director gets totals.
- **Where you ask:** in the command palette (⌘K, F8) and in the guide (F9).

**How it works in this version**
A deterministic parser turns the sentence into a filter object, using the fields in the engine output and the words in the profile. Nothing leaves the machine and every phrasing can be tested. Later, a language model can translate free text into the same filter object; it would see only the sentence and the list of fields, never the records. Same interface as the guide (decision #11).

**Done when**
- A test set of at least 20 phrasings, in English and German, turns into the expected filters.
- Count and total of a view match a direct recompute from the data.
- Unknown words are reported, never silently dropped.
- A saved view survives a reload; the tax advisor's version of any view has no bank or contact fields.

## 9. Open questions

- Werner's reasons for decisions #5 and #12.
- UI language: English with German accounting terms and a DE switch?
- How deep to go on VAT wording in front of accountants (findings phrased as questions, not advice).
- Walkthrough date, and how many working days are left.
- More visual references to follow.

## 10. Change log

| Date | Change |
|---|---|
| 26 Nov 2026 | Draft 1: features F1–F16 and major decisions #2–#12, from the plan of attack and the customer document. |
| 26 Nov 2026 | Added stretch goals: the product works for any company (decision #14). |
| 26 Nov 2026 | Dropped the under-an-hour setup target from the stretch goals. |
| 26 Nov 2026 | Linked the agent framework (decision #16). |
| 26 Nov 2026 | Goal 5 and F13 reworded in plainer language. |
| 26 Nov 2026 | Added F17, onboarding on first open, as the first touchpoint for most customers, and the moment we have to earn their trust from the first minute (decision #19). Goal 1 and the activation metric added. |
| 26 Nov 2026 | Added section 2, product vision (decision #22); later sections renumbered. |
| 26 Nov 2026 | Vision point 3 merged with "nothing changes without me" (decision #23). |
| 26 Nov 2026 | Vision point 4 added: it learns from my decisions (decision #24). |
| 26 Nov 2026 | Goals rewritten as G1–G8, two per vision point; success metrics tagged by vision point, two added (decision #26). |
| 26 Nov 2026 | Problem statement redefined from the brief's situation and the data findings (decision #27). |
| 26 Nov 2026 | Problem statement cut to two paragraphs (decision #29). |
| 26 Nov 2026 | Added F18, ask for your own view (decision #30). |
| 26 Nov 2026 | F12: known limitation on role masking without a backend (decision #41). |
| 26 Nov 2026 | F4: urgency score and labels per question; payments before bookings (decision #65). |
| 26 Nov 2026 | Reworded: the onboarding is the first touchpoint, not "the heart of the product" (decision #21). |
| 26 Nov 2026 | Merged F2 (arrival replay), F3 (arrival overview) and F17 (onboarding) into F1, onboarding on first open (decision #20). |
| 27 Nov 2026 | F4 and F9: the review is one conversation built with A2UI v1.0; the guide panel no longer opens on the review pages (decision #116, Q15). |
| 28 Nov 2026 | Added section 7b: what changed since the first drafts. |
| 28 Nov 2026 | F4: files in the review's chatbox are read in the browser and added to the right list; a Your changes tab (decisions #176, #177). Non-goals narrowed to uploads to a server. |
| 28 Nov 2026 | Section 6: the ease score asked after the last answer, and the completion rate (decision 225). |
| 28 Nov 2026 | F1: step 0 is a sign-in page instead of the role cards (decision #182). |
| 28 Nov 2026 | F1: the onboarding is a sign-in page, then records, key figures and connect your e-mail; the company step moved to Settings (decisions #182, #199, #200, #202). |
| 28 Nov 2026 | F4: the waiting question is a card that can be answered right away; offers to apply an answer to all are questions; a celebration after the last answer (decisions #193, #199, #225). |
| 28 Nov 2026 | F8 and F18: one search, Search and filter, in the page header and on ⌘K, with ready-made searches and filters per view (decisions #208, #209). |
| 28 Nov 2026 | Settings page with Company and Connections tabs, people and roles, a demo Plaid bank flow; home loses the company details card (decisions #216 to #221, #229, #230). |
| 28 Nov 2026 | F6: Bank shows plain names to roles that may see them, opens lineage on a row and matches payments side by side (decision #239). |
| 28 Nov 2026 | Live on Vercel for sharing, built files only (decision #249). |
| 30 Nov 2026 | Section 7b and the feature statuses brought up to date with what was built. |
| 1 Dec 2026 | Layout: the content card fills the width; on wide screens the page centres inside it on white (decision #253). |
| 30 Nov 2026 | The customer document is now draft 5, one page, updated to what was built; the internal FAQ moved out, as its content is in sections 3 and 6 (decision #250). |
