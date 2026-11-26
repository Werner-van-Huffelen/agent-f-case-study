// What the guide answers when asked. Free text never decides anything: it can only ask "why?" (answered
// from the engine's note, the urgency reasons and the evidence) or "what changed?" (from the effect
// of the last answer). Everything else gets a short reply that points back to the buttons.
import { toCents } from '../../data/money';
import { referencedInvoices, referencedTransactions } from '../books';
import type { DecisionGroup } from '../grouping';
import { amountRow, effectAmounts, effectLines, focusGroup, invoiceTarget, openGroups, openQuestionCount, text } from './script';
import type { GuideAmount, GuideInput, GuideKeywords, GuideLine, GuideOption, GuideTurn } from './types';

const EVIDENCE_ROWS = 3;

const answer = (id: string, partial: Partial<GuideTurn> & Pick<GuideTurn, 'lead'>): GuideTurn => ({
  id,
  kind: 'answer',
  groupId: partial.groupId ?? null,
  lead: partial.lead,
  lines: partial.lines ?? [],
  tags: [],
  amounts: partial.amounts ?? [],
  options: partial.options ?? [],
});

/** The group a "why?" is about: the one named, else the one the guide is on, else the first open one. */
function groupForWhy(input: GuideInput, groupId?: string): DecisionGroup | undefined {
  if (groupId !== undefined) return input.groups.find((g) => g.id === groupId);
  return focusGroup(input) ?? openGroups(input)[0] ?? input.groups[0];
}

/**
 * Why a group is where it is: what the group's copy says, the top two reasons of its most urgent
 * question, the engine's own note when it has one, and the invoices the question is about. The money
 * at risk is a figure, so it is an `Amount`, never part of a sentence.
 */
export function answerWhy(input: GuideInput, groupId?: string): GuideTurn {
  const group = groupForWhy(input, groupId);
  if (!group) return answer('answer:why:none', { lead: text('guide.why.nothing') });

  const open = group.questions.find((q) => !(q.decisionId in input.decisions)) ?? group.questions[0];
  const lines: GuideLine[] = [text(group.whyKey, group.params)];
  const amounts: GuideAmount[] = [];

  for (const reason of open?.reasons ?? []) {
    if (reason.key === 'urgency.reason.moneyAtRisk') continue; // a figure: shown below as an Amount
    lines.push(text(reason.key, reason.params));
  }
  if (open && open.moneyAtRisk !== null && open.moneyAtRisk.cents > 0) {
    amounts.push(amountRow('atRisk', text('guide.amount.atRisk'), open.moneyAtRisk, null, null));
  } else if (open && open.moneyAtRisk === null && open.moneyReasonKey !== null) {
    amounts.push(amountRow('atRisk', text('guide.amount.atRisk'), null, null, open.moneyReasonKey, input.books.baseCurrency));
  }

  // The engine's note, in its own words, when it holds no figure: a number the guide can't open is not written down.
  const decisions = group.decisionIds.map((id) => input.books.decisionById.get(id)).filter((d) => d !== undefined);
  const note = decisions.find((d) => d.why_suggested && !/\d/.test(d.why_suggested))?.why_suggested;
  if (note) lines.push(text('guide.why.engineNote'), { raw: note });

  const invoices = [...new Map(decisions.flatMap((d) => referencedInvoices(input.books, d)).map((i) => [i.id, i])).values()].sort((a, b) =>
    a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
  );
  const transactions = new Set(decisions.flatMap((d) => referencedTransactions(input.books, d).map((t) => t.id)));
  if (invoices.length > 0) lines.push(text('guide.why.evidenceInvoices', { count: invoices.length }));
  if (transactions.size > 0) lines.push(text('guide.why.evidenceTransactions', { count: transactions.size }));
  for (const invoice of invoices.slice(0, EVIDENCE_ROWS)) {
    amounts.push(
      amountRow(`invoice:${invoice.id}`, text('guide.amount.invoice', { id: invoice.id }), { cents: toCents(invoice.booked.gross.amount), currency: invoice.booked.gross.currency }, invoiceTarget(invoice.id), null),
    );
  }

  const options: GuideOption[] = [];
  if (input.canOpen.includes('decisions')) {
    options.push({ id: 'review', label: text('guide.option.openInReview'), action: { type: 'go', view: 'decisions', groupId: group.id }, emphasis: 'link' });
  }
  return answer(`answer:why:${group.id}`, {
    groupId: group.id,
    lead: text('guide.why.lead', { title: text(group.titleKey, group.params) }),
    lines,
    amounts,
    options,
  });
}

/** What the last answer changed in the books, from `decisionEffect`; says so plainly when nothing was answered yet. */
export function answerChanged(input: GuideInput): GuideTurn {
  const entries = Object.entries(input.decisions);
  if (entries.length === 0) return answer('answer:changed:none', { lead: text('guide.changed.none') });

  const latest = entries.reduce((best, entry) => (entry[1].at > best[1].at || (entry[1].at === best[1].at && entry[0] > best[0]) ? entry : best));
  const { at, option } = latest[1];
  const ids = entries.filter(([, record]) => record.at === at && record.option === option).map(([id]) => id).sort();
  const decision = input.books.decisionById.get(ids[0]);
  const label = decision?.options.find((o) => o.id === option)?.label ?? option;
  const { lines, effects } = effectLines(input.books, ids, option);

  const options: GuideOption[] = [];
  if (input.canDecide && !input.signedOff) {
    options.push({ id: 'undo', label: text('guide.option.undo'), action: { type: 'undo', decisionIds: ids }, emphasis: 'link' });
  }
  return answer(`answer:changed:${ids.join(',')}`, {
    lead: text('guide.changed.lead', { option: label, count: ids.length }),
    lines: [...lines, text('guide.changed.left', { count: openQuestionCount(input) })],
    amounts: effects.length === 1 ? effectAmounts(effects[0], 'done') : [],
    options,
  });
}

/** The line that confirms an answer was recorded, with the way back. */
export function acknowledge(decisionIds: string[]): GuideTurn {
  return {
    id: `ack:${decisionIds.join(',')}`,
    kind: 'ack',
    groupId: null,
    lead: text('guide.ack.lead', { count: decisionIds.length }),
    lines: [text('guide.ack.undo')],
    tags: [],
    amounts: [],
    options: [{ id: 'undo', label: text('guide.option.undo'), action: { type: 'undo', decisionIds }, emphasis: 'link' }],
  };
}

/** What a free-text question asks for. Only these two are answered; the rest gets `fallbackTurn`. */
export type GuideIntent = 'why' | 'changed';

export function classifyQuestion(question: string, keywords: GuideKeywords): GuideIntent | null {
  const lower = question.toLowerCase();
  const has = (words: readonly string[]) => words.some((word) => word.trim() !== '' && lower.includes(word.trim().toLowerCase()));
  if (has(keywords.why)) return 'why';
  if (has(keywords.changed)) return 'changed';
  return null;
}

/** For a question the guide can't answer: what it can answer, and that decisions are made with the buttons. */
export function fallbackTurn(input: GuideInput): GuideTurn {
  const options: GuideOption[] = [{ id: 'why', label: text('guide.option.why'), action: { type: 'why' }, emphasis: 'link' }];
  if (Object.keys(input.decisions).length > 0) {
    options.push({ id: 'changed', label: text('guide.option.changed'), action: { type: 'changed' }, emphasis: 'link' });
  }
  return answer('answer:fallback', { lead: text('guide.fallback.lead'), lines: [text('guide.fallback.how')], options });
}
