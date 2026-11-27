// What the review works out from the groups: what a row says about the money, and the minutes. Pure, no text. The order of the groups is never changed here: it is the domain's.
import type { CentsAmount, DecisionGroup, PriorityRules } from '../../domain';
import { openQuestions, progressOf } from './model';
import type { Decided } from './model';

/** The answered groups, in the order they were given. */
export const doneGroups = (groups: DecisionGroup[], decisions: Decided): DecisionGroup[] =>
  groups.filter((group) => progressOf(group, decisions).open.length === 0);

/** What a row says about the money: an amount, or why there is none. */
export type Risk = { kind: 'amount'; amount: CentsAmount } | { kind: 'none'; reason: string | null };

/** The money at risk of the group's open questions, in the base currency; the reason when no question has any. */
export function riskOf(group: DecisionGroup, decisions: Decided): Risk {
  const open = openQuestions(group, decisions).length > 0 ? openQuestions(group, decisions) : group.questions;
  const amounts = open.map((question) => question.moneyAtRisk).filter((amount): amount is CentsAmount => amount !== null);
  if (amounts.length === 0) return { kind: 'none', reason: open[0]?.moneyReasonKey ?? null };
  const currency = amounts[0].currency;
  const cents = amounts.filter((amount) => amount.currency === currency).reduce((sum, amount) => sum + amount.cents, 0);
  return cents === 0 ? { kind: 'none', reason: open[0]?.moneyReasonKey ?? null } : { kind: 'amount', amount: { cents, currency } };
}

/** The minutes to answer a group: once for a group answered at once, otherwise per open question. */
export function minutesOf(group: DecisionGroup, decisions: Decided, rules: PriorityRules): number {
  const each = rules.urgency.effortMinutes[group.decisionType] ?? rules.urgency.defaultEffortMinutes;
  const open = progressOf(group, decisions).open.length;
  return each * (group.canApplyToAll ? Math.min(open, 1) : open);
}

/** A score from 0 to 100 as a bar: the group's highest question score. */
export const scoreOf = (group: DecisionGroup): number => Math.max(0, Math.min(100, group.topScore));

const NOTE_KEYS: Record<string, string> = {
  'urgency.moneyAtRisk.none.masterDataOnly': 'decisions.row.masterData',
  'urgency.moneyAtRisk.none.vatCharged': 'decisions.row.noTax',
};
/** The string key that says, in a few words, why a group has no money at risk. */
export const riskNoteKey = (reason: string | null): string => (reason !== null && NOTE_KEYS[reason]) || 'decisions.row.noAmount';
