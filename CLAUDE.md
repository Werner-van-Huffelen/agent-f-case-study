# Agent instructions: the migration experience

Every agent working in this repository reads this file first. It is the shared context; each agent also gets its own brief (see `docs/agents/framework.md`).

## What we're building

The customer-facing migration experience for Agent F: a finance lead, a tax advisor and a managing director see their books arrive from the migration engine, make the decisions only they can make, and open any number down to its source row.

Read before you start, in this order:
1. `docs/prd.md`: features F1, F4–F16 and F18 (F1 is the onboarding), each with requirements and "done when". Your brief names the features you own.
2. `docs/customer-document.md`: what we promised the customer. Don't build anything that contradicts it.
3. `engine-output/README.md`: the shape of the data.

Don't change the PRD, the customer document or the decision log. If you think one of them is wrong, say so in your report.

## Rules that are never broken

**Data**
- `engine-output/` is real customer data: names, e-mail addresses and IBANs. Never send it, or anything derived from it, to an outside service, API, package registry or website.
- Don't print raw records with personal fields into your context or your report. Read the data with scripts that output counts, totals and ids.
- Test fixtures use made-up partners, never copies of real records.
- Never edit `engine-output/`. It is the engine's output, and its mistakes are findings, not bugs to fix.

**Money**
- Amounts are decimal strings in the data. Do maths with integer cents or a decimal library, never with JavaScript floats.
- Every amount on screen goes through the `Amount` component: currency always shown, formatted by locale, opens lineage.
- Never invent a value. Missing data shows as "unknown".
- Don't trust `amount_affected` for ordering: it is `null` for the questions with the most risk. Order comes from the priority rules in the profile.

**Customer neutrality**
- `src/` never mentions Nordlicht, tools, wholesale or any customer. Everything customer-specific lives in `customers/<name>/profile.json`.
- No copy in JSX. All text goes through `t('key')`, which reads from the profile.

**Design system**
- Check `src/components/` before creating a component. Extend through props, don't fork.
- BEM classes with the `ds-` prefix: `ds-[component]__[element]--[modifier]`.
- No inline styles and no hex values in component CSS: use the CSS variables generated from `src/styles/design-tokens.ts`. No new colours.
- Every interactive element works with the keyboard and has a visible focus state.
- Components hug their content by default. Only text fields, selects, date pickers, tables, alerts and loading skeletons fill their container; a layout that wants something full width says so itself.
- One `cta` button (coral, off-black text) per screen, for the step that moves the customer forward. Never white text on coral: it fails contrast.

**UI, UX and copy**
- Werner decides the UI and UX patterns; your brief lists the ones for your work. Build to them. Don't introduce a new pattern; if you think one is needed, propose it in your report.
- You write the copy, in the profile's string table, in the voice of `docs/customer-document.md`: plain language for the finance lead, accounting terms for the tax advisor, calm and specific. Werner reviews all of it.

**Less text, more visual (Werner, 27 Nov, decision 134)**
- Don't use so much text. Say the conclusion in one or two short sentences; put explanations behind a closed fold.
- Try other visual ways to communicate before writing a paragraph: a number with a badge, a small bar, a before/after pair, a status colour with its word, a table row, an icon with a label.
- Where text can't be avoided, break it down with colour and visual hierarchy: a clear lead, smaller muted detail, signal colours (with their word) for what matters, spacing between groups. Never one even wall of text.
- Dividers are full width: a line between rows or sections runs edge to edge of its container (a card's divider bleeds through the card's padding), never an inset stub (Werner, decision 139).

**Clear, natural sentences (Werner, 27 Nov)**
- Use the standard finance terms the users know: receivables, payables, credit note, VAT id, invoice, booking, account. Don't replace them with homemade paraphrases (this replaces the plain-language rule of earlier the same day).
- Write the way a good colleague would say it out loud: full, ordinary sentences with a clear subject and verb. No telegraphic fragments, no riddles split by semicolons, no vague "we" or "it".
- Lead with what the reader needs to know or do, then the reason. Concrete beats abstract: name the number, the customer, the invoice.
- Examples Werner flagged, and how they should read:
  - "Money went back and we can't tell which credit note it settles" → "8 refunds have no matching credit note. Choose the credit note each one belongs to."
  - "Until each is matched, what you owe and what is owed to you is off." → "Your receivables and payables stay incorrect until these payments are matched."
  - "Answers only from your books. It suggests; only you decide." → "The guide only uses your own data. It makes suggestions, but you make the decisions."
- Read every string aloud before keeping it. If it sounds odd spoken, rewrite it.

**Less text, clear hierarchy (Werner, 26 Nov)**
- One job per screen. The top of the screen says what that job is in a title and one line, with the one action that does it. Everything else supports it or waits.
- Word budgets (tightened 27 Nov): a screen shows at most about 80 words before anything is expanded; its intro line at most 10 words; a list row is its title and a badge, no second line; a paragraph one sentence. Labels are nouns or 2–4 word phrases, not sentences. If it needs more, it goes behind "Show details" or into the lineage panel. One exception: the arrival, the import summary, may show up to 240 words (Werner, 28 Nov, decision 143; 240 since the company details, decision 146); the hand-over may show up to 120 (decision 198).
- Show, then explain on request: details, reasons and evidence open on demand (disclosure, the lineage panel, "Why?"), they don't sit on the page.
- Never say the same thing twice on one screen: the guide doesn't repeat the screen's figures or text; it adds the next step.
- Three levels of type at most in view: the page title, section titles, and body; muted grey only for secondary detail, never for whole paragraphs.

## Stack and commands

Vite + React 19 + TypeScript + Vitest + Playwright. No Tailwind, no backend.

| Command | What it does |
|---|---|
| `npm run demo` | Runs the app against `engine-output/` |
| `npm test` | Unit and reconciliation tests |
| `npm run test:e2e` | The journey test: sign in, decide, sign off |
| `npm run check` | Types, then `scripts/check.mjs`: colour values, customer names, float maths on money, inline styles. There is no ESLint. Code imported before the rules applied is held to a baseline (`scripts/check-baseline.json`) that may only shrink; a deliberate exception needs a `check-allow: <reason>` comment on the line |

## Layout

```
engine-output/        the engine's API responses (read only)
customers/<name>/     profile.json per customer
src/data/             typed adapter over engine-output (F15)
src/domain/           grouping, priority, lineage, findings, the guide script (F4, F5, F7, F9)
src/components/       the design system plus new components (F16)
src/screens/          one folder per screen
tests/                unit, reconciliation, e2e
docs/                 PRD, customer document, decision log, agent framework and log
```

## Before you report done

1. `npm run check` and `npm test` pass.
2. Every "done when" for your features in the PRD is met, or you say which isn't and why.
3. Your report says what you changed, what you didn't do, what you assumed, and anything in the data that surprised you.
4. Don't claim something works if you didn't run it.
5. If the change alters the journey, a key screen, a rejected alternative or how a new customer is set up, update `docs/design-rationale.md` in the same change (its "Last updated" line and change log too). The lead agent does this for Werner's decisions as they're logged.
