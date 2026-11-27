import { useApp } from '../../app';
import type { QuickCheckAnswer, QuickCheckItem } from '../../app/state';

// The quick check's answers (F1, step 2) live in the app store, so they survive a reload and "Start
// again" clears them. A correction is a note for the tax advisor, never a change to the data.

export type { QuickCheckAnswer, QuickCheckItem };

export function useQuickCheck(): Partial<Record<QuickCheckItem, QuickCheckAnswer>> {
  return useApp().state.quickCheck;
}
