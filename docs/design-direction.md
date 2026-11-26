# Design direction

Patterns taken from Werner's references in `~/Documents/Case study/Inspiration/` (ten stills and the Dribbble video). Werner decides the UI and UX patterns; this is Claude's reading of the references, **for Werner to confirm or change** before the screens are briefed in wave 3.

## What the references share

- **A calm shell.** A light grey canvas with the app as one white, rounded surface. Left sidebar with small uppercase section headings, counts beside items, the account at the bottom. A slim top bar: breadcrumb on the left, search with a ⌘K hint and the avatar on the right.
- **One primary action per screen**, in black or the accent colour. Everything else is grey text, hairline borders and generous white space.
- **Tables that read like lists:** a bold name with a grey description line under it, status as a small pill, amounts right-aligned, tabs above the table to filter by type.
- **Assistants that work beside the content, not instead of it**, and show what they did.

## Proposed patterns, per part of the product

| Part | Pattern | From |
|---|---|---|
| **Shell** | White rounded app surface on a grey canvas; sidebar with grouped sections and counts (Decisions 11, Found while checking 2); top bar with the lineage breadcrumb and ⌘K search | FiscalPro, Link AI, Conceptzilla |
| **Onboarding progress** (F1) | A "Getting started 3 of 5" card with a progress bar at the bottom of the sidebar | LeadAI |
| **Welcome and home** (F1, steps 0 and 2) | A centred greeting with the company's name and one line on where they stand ("Step 2 of 5 · about 20 minutes left"), then a few large cards for what matters now: what arrived, questions for you, found while checking, books balance | LeadAI, PlanBot, Pathline |
| **Watch the books arrive** (F1, step 1) | A list of steps, each with its name, what it did in small grey text and its result on a line starting with →; a progress bar with "4 of 5 done". The failed load stays in the list, in the error colour | Link AI execution steps |
| **Decisions** (F4) | Groups shown as Done, Up next and Coming up, with a count beside each; one group open at a time | Pathline "Your path" |
| **The guide** (F9) | A panel on the right with the guide's name, a trust line under the header ("Answers only from your books. It suggests; only you decide."), context cards for the current state, and suggested questions as chips above the input ("Why is VAT first?", "What changed after my last answer?") | Pathline, Link AI |
| **Lineage panel** (F7) | The right-hand panel with tabs (Where from · Postings · Versions · Who decided) and label-value rows | Conceptzilla |
| **Books** (F6) | Tabs per type above the table, search and filter on the right, two-line rows, status pills, right-aligned amounts, pagination | Chart of Accounts, FiscalPro |
| **Home figures** (F1, step 2) | A row of figure cards: icon, large number, label. Every number opens its lineage | FiscalPro |
| **Ask for your own view** (F18) | A prompt box with suggestion chips under it ("Open invoices over €10,000", "Payments without an invoice") | LeadAI, Jolene, Link AI |

## What we don't take, and why

- **Glowing orbs, swirls, glass and gradients.** They read as AI hype. Agent F's tone is "quiet confidence", and trust from the first minute (vision point 1) isn't helped by decoration.
- **"Overdue" in red.** FiscalPro shows it; our data says "no payment found yet", which is not the same thing (`PLAN.md` 2b).
- **"+12 % vs last month".** A migration has no last month to compare with; figures here show where they came from instead.
- **Chat as the main screen.** The guide sits beside the screens (decision #10); the product works without it.
- **Their brand colours** (blue, orange, purple). The accent comes from the customer profile.
