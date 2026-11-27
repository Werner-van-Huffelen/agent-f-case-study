// Typed questions (Q15): a fixed set of intents, worked out from the words in the profile. Nothing else is understood.
import type { AgentContext } from './types';

export type Intent = 'whyFirst' | 'whySuggestion' | 'changes' | 'skip' | 'left' | 'records' | 'candidates' | 'format' | 'answered';
export const INTENTS: readonly Intent[] = ['whyFirst', 'whySuggestion', 'changes', 'skip', 'left', 'records', 'candidates', 'format', 'answered'];

const words = (list: string): string[] => list.split(',').map((word) => word.trim().toLocaleLowerCase()).filter(Boolean);

/** Which intent a typed sentence is, or null. The keywords are the profile's (`review.keywords.*`), checked in this order. */
export function classify(ctx: Pick<AgentContext, 'say'>, text: string): Intent | null {
  const lower = text.toLocaleLowerCase();
  const has = (intent: Intent) => words(ctx.say(`review.keywords.${intent}`)).some((word) => lower.includes(word));
  for (const intent of ['records', 'candidates', 'format', 'answered', 'whySuggestion', 'changes', 'skip', 'left', 'whyFirst'] as const) if (has(intent)) return intent;
  return null;
}
