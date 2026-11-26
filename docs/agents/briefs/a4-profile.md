# Brief: A4 Profile · wave 2 · 26 Nov 2026

**Goal:** everything that differs per customer lives in one settings file, and the product reads it: name, colours, words, roles and permissions, priorities, language.

**Features:** F13 in `docs/prd.md` (and the stretch goals in its section 3). Done when: the Nordlicht profile loads and validates, `t()` and the brand work, a second profile changes words, colours and roles without a code change, `npm run new-customer <name>` creates a starting profile, and `npm test` and `npm run check` pass.

**You own:** `customers/`, `src/profile/`, `scripts/new-customer.mjs`, `tests/profile/`, and one script line in `package.json` (`"new-customer": "node scripts/new-customer.mjs"`). **Don't touch:** `src/data/`, `src/domain/` (another agent builds it at the same time), `src/components/`, `docs/`.

## The profile format (proposed by Claude, for Werner to confirm; build it as specified)

`customers/<id>/profile.json`, validated at load time with clear error messages (no new dependency: write a small validator).

- `id`, `displayName` (optional; falls back to the name in the engine output), `locale` (e.g. `de-DE`), `language` (`en` or `de`), `chartOfAccounts` (e.g. `SKR04`).
- `brand`: `accent`, `accentLight`, `accentDark` as colours. Applying the profile sets `--ds-brand`, `--ds-brand-light` and `--ds-brand-dark` on the document root. Colours are allowed in profile JSON, never in `src/`.
- `roles`: keyed by the role ids in the engine output's users (`finance_lead`, `tax_advisor`, `owner`). Each has a string key for its name and description, and permissions: `canDecide`, `canSignOff`, `canSeeBankDetails`, `canSeeContactDetails`, `view` (`full`, `books`, `overview`). Roles in the engine output that the profile doesn't define get the most restrictive permissions, not the most open.
- `priorities`: the decision-ordering rules. Another agent defines the exact type in `src/domain/priority.ts` at the same time; put in the profile an object with the shape described there in its brief: tier order (`tax`, `bookings`, `payments`, `housekeeping`, `safe`), the order of tax risk kinds (`zeroRatedNoVatId`, `missingCountry`, `malformedVatIdDomestic`), and the sort within other tiers (`moneyAtStake`). Validate only that it's present and has those three parts; wiring comes in wave 3.
- `strings`: per language, the string table for `t()`. Keys are dotted (`group.tax.zeroRatedNoVatId.title`), values may have `{param}` placeholders. Start with the role names and descriptions, the onboarding step titles (steps 0 to 5 of F1 in the PRD) and the sidebar sections; screens add their keys in wave 3.
- `vocabulary`: the customer's own words for common terms (`customer`, `supplier`, `invoice`), usable inside strings as `{vocab.customer}`.

**`t(key, params?)`** in `src/profile/`: looks up the key in the active language, falls back to English, and in development returns the key itself in brackets and records it as missing (exported, so a test can assert no keys are missing). Never throws.

**Copy:** write the English strings in the voice of `docs/customer-document.md`: plain words for the finance lead, calm and specific. German only for the role names for now. Werner reviews all copy.

## Profiles to create
1. `customers/nordlicht/profile.json`: the first customer. Accent: keep the design system's current brand values.
2. `customers/example-saas/profile.json`: a made-up Munich SaaS startup, to prove the format: different accent, vocabulary (`client`, `vendor`), roles (a founder with `full` view, an outside accountant with `books` view, no managing director), English only. It has no engine output yet; that's fine.

**`npm run new-customer <id>`** copies a template into `customers/<id>/profile.json`, refuses to overwrite an existing one, and prints what to fill in.

**Rules:** nothing customer-specific in `src/` (`npm run check` scans it). No inline styles; the brand goes through CSS variables.

**Checks (write first):** both profiles validate; an invalid profile fails with a useful message; `t()` with params, vocabulary, fallback and missing keys; applying each profile sets the three brand variables; an undefined role gets the most restrictive permissions; `new-customer` creates a file and refuses to overwrite.

**Model · effort:** Sonnet · medium.

**Report back** (under 300 words): what you built, test results, choices the format above didn't settle, and anything you didn't do.
