import type { RoleView } from '../profile';

/** The screens. `welcome` is step 0 and is shown without the shell. */
export const VIEWS = ['welcome', 'arrival', 'home', 'decisions', 'books', 'handover', 'bank', 'accounts', 'customers', 'suppliers', 'vat', 'settings'] as const;
export type View = (typeof VIEWS)[number];

export const isView = (value: unknown): value is View => typeof value === 'string' && (VIEWS as readonly string[]).includes(value);

// ---- the onboarding (F1) -------------------------------------------------------------------------
// Step 0 welcome, 1 watch the books arrive, 2 understand what happened (the home screen), 3 decide,
// 4 see where a number came from (the books, where a figure opens down to its row), 5 hand it over.

export const STEP_VIEWS: readonly View[] = ['welcome', 'arrival', 'home', 'decisions', 'books', 'handover'];
export const LAST_STEP = STEP_VIEWS.length - 1;

export const viewOfStep = (step: number): View => STEP_VIEWS[Math.min(Math.max(step, 0), LAST_STEP)];
/** The step a screen belongs to, or -1 for a screen outside the onboarding. */
export const stepOfView = (view: View): number => STEP_VIEWS.indexOf(view);

/**
 * The steps a role goes through after the welcome (F1, "per role"): everything for the full view;
 * arrive, check and trace for a reader of the books; the one overview screen for the managing director.
 */
const STEPS_BY_VIEW: Record<RoleView, readonly number[]> = {
  full: [1, 2, 3, 4, 5],
  books: [1, 2, 4],
  overview: [2],
};
export const stepsFor = (roleView: RoleView): readonly number[] => STEPS_BY_VIEW[roleView];

/** The first step of the role that isn't done yet, as a view; the home screen once all are done. */
export function resumeView(completed: readonly number[], roleView: RoleView): View {
  const next = stepsFor(roleView).find((step) => !completed.includes(step));
  return next === undefined ? 'home' : viewOfStep(next);
}

/** The step after `step` for this role, or null after the last one. */
export function nextStep(step: number, roleView: RoleView): number | null {
  return stepsFor(roleView).find((candidate) => candidate > step) ?? null;
}

// ---- who sees what (F11) ---------------------------------------------------------------------------

const VIEW_ACCESS: Record<RoleView, readonly View[]> = {
  full: VIEWS,
  books: VIEWS,
  overview: ['welcome', 'home'],
};

/** Whether a role with this view may open the screen. Whether it can act on it is `Permissions`' job. */
export const canOpenView = (roleView: RoleView, view: View): boolean => VIEW_ACCESS[roleView].includes(view);
