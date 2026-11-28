// The review's first-visit explainer (decision 158) is due once the onboarding ends; the review shows it
// the first time it opens after that, then never again by itself. Kept for the browser session, so a
// reload in between still shows it; without session storage it lives as long as the page.
const KEY = 'agent-f:review-intro-due';
let due = false;

export function markReviewIntroDue(): void {
  due = true;
  try {
    window.sessionStorage.setItem(KEY, '1');
  } catch {
    // The in-memory flag is enough.
  }
}

/** True once after the onboarding: reading it clears it. */
export function takeReviewIntroDue(): boolean {
  let stored = false;
  try {
    stored = window.sessionStorage.getItem(KEY) === '1';
    window.sessionStorage.removeItem(KEY);
  } catch {
    // Fall back to the in-memory flag.
  }
  const result = due || stored;
  due = false;
  return result;
}
