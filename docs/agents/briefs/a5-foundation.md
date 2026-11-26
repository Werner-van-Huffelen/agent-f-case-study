# Brief: A5 App foundation · wave 3b · 26 Nov 2026

**Goal:** the frame every screen plugs into, so the screen agents can then work in parallel without touching the same files.

**Features:** F1 (onboarding flow and resume), F11 (roles), F12 (permissions), F13 (profile wiring), F14 (states). Done when: `npm run demo` opens the app in the shell with the Nordlicht profile, a role can be picked, the six onboarding steps exist as placeholder screens you can move between, progress survives a reload, and `npm test` and `npm run check` pass.

**You own:** `src/app/` (new), `src/main.tsx`, `src/profile/` (only to add per-area string files and a React hook), `customers/nordlicht/strings/` and `customers/example-saas/strings/` (new), `tests/app/`. **Don't touch** `src/data/`, `src/domain/`, `src/components/` (use them), `docs/`.

## Build

1. **Profile in React.** A `ProfileProvider` that loads the active profile (Nordlicht by default; `?customer=<id>` switches, so the live session can show another customer) and applies its brand. `useT()` returns `t` for the active language. `useProfile()` and `usePermissions()` for the current role.
2. **Strings per area.** Each profile keeps its existing `strings`, and can add files in `customers/<id>/strings/<area>.json` (`shell`, `welcome`, `arrival`, `home`, `decisions`, `lineage`, `handover`, `guide`, `books`, `urgency`, `findings`, `effects`). The loader merges them (a key defined twice is a validation error). Each screen agent then owns one file. Move nothing that exists; add the `shell` and `welcome` files yourself.
3. **App state.** One store (React context + reducer, no new dependency) for: the current role, the onboarding step reached and completed steps, the decisions taken (decision id → option, who, when; undoable until sign-off), whether the guide is open, sign-off. Persisted in `localStorage` per customer; a reset action for the walkthrough.
4. **Navigation.** No router dependency: a small state-based navigator with the views `welcome`, `arrival`, `home`, `decisions` (with an optional group id), `books`, `handover`, plus an optional right-hand panel (`guide` or `lineage` with a target). The URL hash mirrors the view so a reload lands in the same place.
5. **Shell wiring.** `AppShell` (pass `sidebarLandmark={false}`, since `SidebarNavigation` brings its own landmark) with the sidebar (`SidebarNavigation`): sections from the profile's strings, counts from the domain (open questions per tier, findings), and the "Getting started n of 5" card (`NavFeaturedCard` with the real progress). The top bar shows the lineage breadcrumb slot, the ⌘K hint (opens `CommandPalette`, empty for now) and the role's avatar with "switch role".
6. **Welcome (step 0, F1):** "Welcome, {company}" (company from the profile's `displayName`, else the engine's name), one card per role from the engine's users with its description, picking one stores the role and goes to the arrival. Copy in `customers/nordlicht/strings/welcome.json`, in the customer document's voice.
7. **Placeholder screens** for arrival, home, decisions, books and handover: title and a "being built" empty state, so the flow can be clicked through.
8. **Permissions:** `usePermissions()` from the profile (most restrictive for undefined roles); views a role may not see show a calm "not available for your role" state; the tax advisor never gets decide buttons.
9. **Loading and errors (F14):** a `Skeleton` while the API functions resolve; an error state if they fail.

**Patterns (decided by Werner):** `docs/design-direction.md`; the guide open by default after the arrival, as a right-hand panel; quick check at the end of step 2; decide (step 3) before trace (step 4).

**Checks (tests first):** the role picker stores the role; progress and decisions survive a reload (a fake storage); undo works until sign-off; `?customer=example-saas` loads that profile and its brand; a duplicate string key across area files fails validation; a role without `canDecide` sees no decide controls on a placeholder; the hash restores the view.

**Model · effort:** Sonnet · high.

**Report back (under 300 words):** what you built, the API the screen agents should use (store actions, navigator, hooks), choices the patterns didn't cover, and the results of `npm test` and `npm run check`.
