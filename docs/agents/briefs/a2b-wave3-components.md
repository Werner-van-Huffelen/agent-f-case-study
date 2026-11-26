# Brief: A2b Components · wave 3a · 26 Nov 2026

**Goal:** the five shared components the screens need that the design system doesn't have (decision #70), plus one fix.

**Features:** F1, F4, F7, F9, F18 in `docs/prd.md` use them. Done when: each is in `src/components/<Name>/` with a test, exported from `src/components/index.ts`, shown in its states in the gallery, and `npm test` and `npm run check` pass.

**You own:** `src/components/`, `src/gallery/`, the `@import` lines in `src/styles/global.css`. **Don't touch** `src/data/`, `src/domain/`, `src/profile/`, `customers/`, `scripts/`, `docs/`.

**Read first:** `CLAUDE.md`, `docs/design-direction.md` (patterns, confirmed by Werner), the existing `Button`, `Badge`, `Amount`, `Timeline` and `SlideoutPanel` for structure. The theme is Agent F's (`src/styles/theme.css`): off-white canvas, `--ds-surface` for surfaces (never full white), off-black primary, coral `cta`. Buttons are sentence case.

## Components (patterns decided by Werner; build to them)

1. **AppShell**: the product frame. A sidebar slot on the left, a top bar (breadcrumb slot on the left; ⌘K search hint, a slot for actions and the avatar on the right), the content area, and an optional right-hand panel slot (the guide or lineage). Calm: surfaces on the canvas, hairline borders, no shadows. Landmarks: `nav`, `header`, `main`, `aside`. A skip link to the main content.
2. **ProgressBar**: a bar with a text label beside or above it ("4 of 5 done"). Value and max as numbers, label as a prop (no copy in the component). `role="progressbar"` with `aria-valuenow`/`aria-valuemax`/`aria-valuetext`. Never colour alone.
3. **FigureCard**: a large figure with a label and an optional icon and line of context, for the home screen. The figure is an `Amount` (or a plain count) and the whole card opens its lineage when `onOpen` is given: a real button with an accessible name including label and value. Optional state: provisional (from `Amount`).
4. **StepList**: grouped steps for decisions: "Done", "Up next", "Coming up", each with a count; one group open at a time (disclosure, keyboard operable). Each item shows a title, a short line, an urgency label (a `Badge`: Do now, Next, Can wait, passed in as text) and an optional "quick" tag. Selecting an item calls back; the current item is marked `aria-current`.
5. **AskBox**: a text field with a send button and suggestion chips underneath, for the guide and "ask for your own view". Enter sends, Shift+Enter makes a new line; chips fill or send (prop). Labelled for screen readers; the send button is disabled when empty. No AI wording or decoration.

**Fix:** `NavFeaturedCard` always prints "60%" next to its progress bar. Show the real value, or let the caller pass the text; use `ProgressBar` inside if that's simplest.

**Rules:** as in `CLAUDE.md`: CSS variables only (no colour values), no inline styles, `ds-` BEM, all visible text through props, keyboard and visible focus for everything interactive, components hug their content (the shell and progress bar fill their container).

**Checks:** a test per component (`// @vitest-environment jsdom`): renders, keyboard paths (StepList arrows/Enter, AskBox Enter vs Shift+Enter, FigureCard as a button only with `onOpen`), accessible names and roles.

**Model · effort:** Sonnet · medium.

**Report back (under 250 words):** what you built, choices the patterns didn't cover, results of `npm test` and `npm run check`.
