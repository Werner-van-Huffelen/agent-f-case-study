# Brief: A5 Sidebar C · wave 3b · 26 Nov 2026

**Goal:** replace the migration-specific sidebar with option C (Werner, decision #85): generic ERP sections plus one "To review" inbox that outlives the migration.

**You own:** `src/app/`, `src/screens/` (new placeholder screens only; don't change welcome), `src/components/Navigation/` (only to add section headings to `SidebarNavigation`), `customers/*/strings/shell.json`, `tests/app/`, the Navigation component tests. **Don't touch** `src/data/`, `src/domain/`, `src/profile/`, `docs/`.

## The sidebar (top to bottom)

1. **Home** (`home`).
2. **To review** (`decisions`): the migration's questions and the "found while checking" items in one inbox. Badge: the number of questions labelled Do now, as text ("2 do now", from the urgency labels in `useAppData().groups`), or the open count if none are Do now. No tier children any more; the Decisions screen groups them itself. For a role that can't decide (`canDecide` false, e.g. the tax advisor) the same item reads **Decision record** with a badge like "12 decided" (from the store), because for that role it's a read-only record of what the finance lead decided, not work.
3. Section **Books**: **Invoices** (the existing `books` view; keep its id so the onboarding's step 4 still lands there, change only its title), **Bank** (new view `bank`), **Accounts** (new view `accounts`).
4. Section **Contacts**: **Customers** (`customers`), **Suppliers** (`suppliers`).
5. Section **Reports**: **VAT** (`vat`).
6. The "Getting started" card, until the onboarding is done (as now).
7. The footer with the role switcher and "Start again" (as now).

**Remove** the separate "Found while checking" and "Hand it over" items: hand-over stays reachable from the "Getting started" card and the home screen (the home screen agent will add it).

**Section headings:** `SidebarNavigation` has no headings. Add an optional `section?: string` on `NavItem` (render a small heading before the first item of each section: 12px, muted, sentence case, not focusable, and group each section in a `role="group"` with `aria-label`), or an equivalent small API. Keep it backwards compatible and tested.

**New views** `bank`, `accounts`, `customers`, `suppliers`, `vat`: placeholders using `ViewPlaceholder` (title, "being built"), each in its own folder under `src/screens/` exported from `index.ts`, and wired in `src/app/screens.ts`, `views.ts` (not onboarding steps), `titles.ts` and the hash. Access: the full view sees all; the books view (tax advisor) sees all except none hidden, but contact details stay masked later; the overview (managing director) keeps welcome and home only.

**Copy** in `customers/nordlicht/strings/shell.json` and `customers/example-saas/strings/shell.json` (the example customer says "Clients" and "Vendors", from its vocabulary), in the customer document's voice. Icons from the existing set (inbox, file, bank, list, users, truck, receipt).

**Checks (tests first):** the finance lead sees Home, To review with "2 do now", the three sections and their items, and no Found while checking or Hand it over item; the tax advisor sees "Decision record"; the managing director sees Home only; each new view opens from the sidebar and survives a reload; section headings are announced as groups; the example customer's sidebar shows its own words.

**Model · effort:** Sonnet · medium.

**Report back (under 200 words):** what changed, the results of `npm test` and `npm run check`.
