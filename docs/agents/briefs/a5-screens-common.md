# Wave 3b screens: what every screen agent shares · 26 Nov 2026

Read this with your own brief (`a5-screen-<name>.md` or `a6-guide.md`).

**Read first:** `CLAUDE.md`, `docs/design-direction.md` (patterns, confirmed by Werner), `docs/customer-document.md` (the voice of the copy), your PRD sections in `docs/prd.md`, and `src/app/index.ts` for the API.

**The app API** (import from `src/app`): `useApp()` → `{ state, actions }` (`decide(ids, option, groupId?)`, `undo(ids)`, `completeStep`, `reachStep`, `setGuideOpen`, `signOff`); `useNavigator()` → `go(view, { groupId })`, `openPanel({ type: 'lineage', target })`, `closePanel`, `toggleGuide`; `useAppData()` → `books`, `rules`, `groups` (with urgency: `label`, `topScore`, `questions`), `findings`, `company`; `usePermissions()`, `useRole()`, `useT()`, `useProfile()`, `useOpenCounts()`, `useBreadcrumb(items)`. Domain functions come from `src/domain` (`decisionEffect`, the lineage functions, `scoreQuestions`, `emittedStringKeys`).

**You own** only your screen's folder under `src/screens/<name>/` (keep its `index.ts` export name) and your area's string file `customers/nordlicht/strings/<area>.json` (and the same file for `customers/example-saas/`). Tests in `tests/screens/<name>/`. **Don't touch** `src/app/`, `src/components/`, `src/domain/`, `src/data/`, `src/profile/`, other screens or other string files: if you need a change there, say so in your report. Other screen agents work at the same time.

**Rules (from `CLAUDE.md` and Werner's decisions):**
- Every amount is an `Amount` and opens its lineage (`openPanel({ type: 'lineage', target })`). Never format money yourself.
- All text through `t()`, written by you in your string file, in the customer document's voice: plain words for the finance lead, accounting terms for the tax advisor. Werner reviews it. Sentence case; buttons too (no uppercase).
- Components from `src/components` only; hug by default; CSS variables only; no inline styles; keyboard and visible focus.
- One coral `cta` per screen at most, for the step that moves the customer forward. The outline button is the secondary.
- Permissions: a role without `canDecide` never sees decide controls; the tax advisor and managing director never see bank or contact details.
- States (F14): loading (`Skeleton`), empty (`EmptyState`), provisional and unknown amounts, failed loads shown, never hidden.
- Use the real data: no figures typed into the code. Tests assert on real figures from the data where it matters.

**Checks:** tests for the screen's behaviour and roles; `npm test` and `npm run check` pass. Don't start a dev server (one runs on port 5180). Don't use git commands that change state.
