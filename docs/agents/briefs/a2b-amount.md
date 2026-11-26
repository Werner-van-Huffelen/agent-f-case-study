# Brief: A2b Amount · wave 1 follow-up · 26 Nov 2026

**Goal:** the `Amount` component: the only way any amount appears on screen in this product.

**Features:** F7 and F16 in `docs/prd.md`. Done when: `Amount` is exported from `src/components/index.ts`, has a test, is in the gallery, and `npm test` and `npm run check` pass.

**You own:** `src/components/Amount/`, plus one export line in `src/components/index.ts`, one `@import` line in `src/styles/global.css`, and an Amount section in `src/gallery/Gallery.tsx`. **Don't touch** anything else.

**Inputs:** `formatMoney(cents, currency, locale)` in `src/data/money.ts` (read it, don't change it). The component structure of the existing components (`Badge`, `Tag`), and `useDialogBehavior` is not needed here.

**UI and UX patterns (decided by Werner)**
- **Every amount opens where it came from.** When an `onOpen` handler is given, the amount is a button (keyboard focusable, Enter and Space open it) that opens the lineage panel. Without `onOpen` it is plain text.
- **The currency is always shown**, formatted by locale.
- **Right-aligned in tables**, with tabular figures so columns line up (`font-variant-numeric: tabular-nums`).
- **States**, as a `state` prop:
  - `provisional`: depends on an open question. Shown with a subtle dotted underline and a text label for screen readers; the visible label comes in as a prop (no copy in components).
  - `unknown`: there is no value. Shows a dash and an accessible label from props; never `0`.
- Negative amounts keep their sign; no red colouring by default (a credit note isn't an error).

**Props (proposal; keep it this small):** `cents: number | null`, `currency: string`, `locale: string`, `state?: 'final' | 'provisional' | 'unknown'`, `onOpen?: () => void`, `label?: string` (accessible name, e.g. "Open receivables"), `stateLabel?: string`, `align?: 'start' | 'end'`.

**Rules:** as in `CLAUDE.md`: no inline styles, no colour values, `ds-amount` BEM classes, no visible strings in the component.

**Checks:** a test with `// @vitest-environment jsdom`: formats `de-DE` and `en-GB`; renders a button only with `onOpen`; Enter calls `onOpen`; `unknown` never shows `0`; `provisional` exposes its label.

**Model · effort:** Sonnet · medium.

**Report back:** what you built, any choice the patterns didn't cover, and the results of `npm test` and `npm run check`. Under 200 words.
