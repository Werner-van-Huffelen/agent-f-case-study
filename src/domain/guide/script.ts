// The guide's script: `nextTurn(state)` walks the onboarding (arrival, what happened, the groups in
// the order the domain gives, open a number, hand over). It is pure: the same state gives the same
// turn, and a turn is a message (string key + params), figures to show as `Amount`s and options that
// are actions. Free text never decides anything; see answers.ts for "why?" and "what changed?".
import type { Books, CentsAmount } from '../books';
import { decisionEffect } from '../effect';
import { optionInput } from './input';
import { suggestAnswer } from './suggest';
import type { EvidenceRef } from './suggest';
import { recordKindFor } from './candidates';
import type { OptionEffect, TotalChange } from '../effect';
import type { DecisionGroup } from '../grouping';
import type {
  GuideAmount,
  GuideInput,
  GuideLine,
  GuideLineageTarget,
  GuideOption,
  GuideParams,
  GuideText,
  GuideTurn,
  GuideView,
} from './types';

// ---- small helpers ------------------------------------------------------------------------------

export const text = (key: string, params?: GuideParams): GuideText => (params ? { key, params } : { key });

/** The values a group's title and why need: its own params and, where it is about one partner, that partner's name. */
export function groupParams(books: Books, group: DecisionGroup): GuideParams {
  const partnerId = group.params.partnerId;
  if (typeof partnerId !== 'string') return { ...group.params };
  return { ...group.params, partner: books.partnerById.get(partnerId)?.name ?? partnerId };
}

/** The lineage the domain can show for the open receivables total (and, beside it, the credit notes left out). */
export const OPEN_RECEIVABLES_TARGET: GuideLineageTarget = { kind: 'total', id: 'openReceivables' };
export const invoiceTarget = (id: string): GuideLineageTarget => ({ kind: 'invoice', id });
export const accountTarget = (id: string): GuideLineageTarget => ({ kind: 'account', id });

const openIdsOf = (group: DecisionGroup, input: Pick<GuideInput, 'decisions'>): string[] =>
  group.decisionIds.filter((id) => !(id in input.decisions));

const canOpen = (input: GuideInput, view: GuideView): boolean => input.canOpen.includes(view);

/** The open questions, all groups together. */
export const openQuestionCount = (input: Pick<GuideInput, 'groups' | 'decisions'>): number =>
  input.groups.reduce((sum, group) => sum + openIdsOf(group, input).length, 0);

/** The groups that still have an open question. */
export const openGroups = (input: Pick<GuideInput, 'groups' | 'decisions'>): DecisionGroup[] =>
  input.groups.filter((group) => openIdsOf(group, input).length > 0);

/** The group the guide is on: the first open one, in the domain's order, that wasn't left for later. */
export function focusGroup(input: GuideInput): DecisionGroup | undefined {
  return openGroups(input).find((group) => !input.skipped.includes(group.id));
}

export function amountRow(
  id: string,
  label: GuideText,
  money: CentsAmount | null,
  target: GuideLineageTarget | null,
  unknownKey: string | null,
  currency = '',
): GuideAmount {
  return money === null
    ? { id, label, cents: null, currency, state: 'unknown', stateKey: unknownKey, target: null }
    : { id, label, cents: money.cents, currency: money.currency, state: 'final', stateKey: null, target };
}

const turn = (partial: Partial<GuideTurn> & Pick<GuideTurn, 'kind' | 'lead'> & { id?: string }): GuideTurn => ({
  id: partial.id ?? `${partial.kind}:${partial.groupId ?? ''}`,
  kind: partial.kind,
  groupId: partial.groupId ?? null,
  lead: partial.lead,
  lines: partial.lines ?? [],
  tags: partial.tags ?? [],
  amounts: partial.amounts ?? [],
  options: partial.options ?? [],
});

const go = (id: string, key: string, view: GuideView, emphasis: GuideOption['emphasis'], groupId?: string): GuideOption => ({
  id,
  label: text(key),
  action: groupId === undefined ? { type: 'go', view } : { type: 'go', view, groupId },
  emphasis,
});

// ---- what a group can be answered with, here ----------------------------------------------------

/**
 * The options the guide offers for a group: those every open question can take without choosing a
 * record first. Empty when the group needs an answer one by one (more than one question, no single
 * answer fits all) or when the role may not decide.
 */
export function guideOptions(input: GuideInput, group: DecisionGroup): { id: string; label: string }[] {
  if (!input.canDecide) return [];
  const open = openIdsOf(group, input);
  if (open.length === 0 || (open.length > 1 && !group.canApplyToAll)) return [];
  const first = input.books.decisionById.get(open[0]);
  if (!first) return [];
  return first.options
    .filter((option) => optionInput(first.type, option.id) === null)
    .filter((option) => open.every((id) => decisionEffect(input.books, id, option.id).status !== 'needsChoice'))
    .map((option) => ({ id: option.id, label: option.label }));
}

/** The options of a group that need a value or a message: the guide opens the composer for them. */
export function composeOptions(input: GuideInput, group: DecisionGroup): { id: string; label: string }[] {
  if (!input.canDecide) return [];
  const open = openIdsOf(group, input);
  const first = open.length > 0 ? input.books.decisionById.get(open[0]) : undefined;
  if (!first || open.length > 1) return [];
  return first.options.filter((option) => optionInput(first.type, option.id) !== null).map((option) => ({ id: option.id, label: option.label }));
}

// ---- effects ------------------------------------------------------------------------------------

/** The lineage a before-and-after total opens, where the domain has one. */
function totalTarget(change: TotalChange): GuideLineageTarget | null {
  switch (change.key) {
    case 'openReceivables':
      return OPEN_RECEIVABLES_TARGET;
    case 'openCreditNotes':
      return { kind: 'total', id: 'openCreditNotes' };
    case 'openPayables':
      return { kind: 'total', id: 'openPayables' };
    case 'accountBalance':
      return change.account === undefined ? null : accountTarget(change.account);
    default:
      return null;
  }
}

/** What an answer does, in words: one line per distinct effect, with how many questions it is true for. */
export function effectLines(books: Books, decisionIds: string[], option: string, recordId?: string): { lines: GuideLine[]; effects: OptionEffect[] } {
  const effects = decisionIds.filter((id) => books.decisionById.has(id)).map((id) => decisionEffect(books, id, option, recordId !== undefined ? { recordId } : {}));
  const distinct = new Map<string, { effect: OptionEffect; count: number }>();
  for (const effect of effects) {
    const key = `${effect.summaryKey}\u0000${JSON.stringify(effect.params)}`;
    const entry = distinct.get(key);
    if (entry) entry.count += 1;
    else distinct.set(key, { effect, count: 1 });
  }
  const lines: GuideLine[] = [...distinct.values()].map(({ effect, count }) => {
    // Where an effect names accounts, the account's name goes with its number, as on the review screen.
    const params: GuideParams = { ...effect.params };
    for (const [side, name] of [['from', 'fromName'], ['to', 'toName']] as const) {
      const id = effect.params[side];
      if (typeof id === 'string') params[name] = books.accountById.get(id)?.name ?? id;
    }
    const summary = text(effect.summaryKey, params);
    return count > 1 ? text('guide.effect.count', { count, effect: summary }) : summary;
  });
  const unknown = [...new Set(effects.flatMap((effect) => effect.unknownKeys))];
  if (unknown.length > 0) lines.push(text('guide.effect.unknownIntro'), ...unknown.map((key) => text(key)));
  return { lines, effects };
}

/** The figures of one answer's effect: the money it moves and before and after of each total it touches. */
export function effectAmounts(effect: OptionEffect, after: 'preview' | 'done'): GuideAmount[] {
  const rows: GuideAmount[] = [];
  if (effect.amount) rows.push(amountRow(`moves:${effect.decisionId}`, text('guide.amount.moves'), effect.amount, null, null));
  effect.totals.forEach((change, index) => {
    const what = text(`guide.total.${change.key}`, change.account === undefined ? undefined : { account: change.account });
    const target = totalTarget(change);
    rows.push(amountRow(`before:${index}`, text('guide.amount.before', { what }), change.before, target, null));
    const next = amountRow(`after:${index}`, text('guide.amount.after', { what }), change.after, target, null);
    rows.push(after === 'preview' ? { ...next, state: 'provisional', stateKey: 'guide.state.afterConfirm' } : next);
  });
  return rows;
}

// ---- the turns ----------------------------------------------------------------------------------

/** The guide's next message for this state. */
export function nextTurn(input: GuideInput): GuideTurn {
  const { steps, completed, step } = input;
  if (input.signedOff) return signedOffTurn();
  if (steps.includes(1) && step <= 1) return arrivalTurn(input);
  if (steps.includes(2) && step === 2 && !completed.includes(2)) return happenedTurn(input);
  if (input.canDecide && steps.includes(3)) {
    const confirm = confirmTurn(input);
    if (confirm) return confirm;
    const focus = focusGroup(input);
    if (focus) return groupTurn(input, focus);
  }
  if (steps.includes(4) && !completed.includes(4)) return traceTurn(input);
  if (steps.includes(5)) return handoverTurn(input);
  return doneTurn(input);
}

function arrivalTurn(input: GuideInput): GuideTurn {
  const arrived = input.completed.includes(1);
  if (!arrived) {
    return turn({
      kind: 'arrival',
      id: 'arrival:watching',
      lead: text('guide.arrival.watching'),
      options: canOpen(input, 'arrival') ? [go('arrival', 'guide.option.watchArrival', 'arrival', 'primary')] : [],
    });
  }
  return turn({
    kind: 'arrival',
    id: 'arrival:arrived',
    lead: text('guide.arrival.lead'),
    options: canOpen(input, 'home') ? [go('home', 'guide.option.seeWhatHappened', 'home', 'primary')] : [],
  });
}

function happenedTurn(input: GuideInput): GuideTurn {
  const first = focusGroup(input);
  const options: GuideOption[] = [];
  let lead: GuideText;
  if (input.canDecide && input.steps.includes(3) && first && canOpen(input, 'decisions')) {
    lead = text('guide.happened.questions');
    options.push(go('start', 'guide.option.startGroups', 'decisions', 'primary', first.id));
  } else if (input.steps.includes(4) && canOpen(input, 'books')) {
    lead = text(first ? 'guide.happened.waiting' : 'guide.happened.noQuestions');
    options.push(go('trace', 'guide.option.traceNumber', 'books', 'primary'));
  } else {
    lead = text('guide.happened.noQuestions');
  }
  if (options.length === 0 && canOpen(input, 'home')) options.push(go('home', 'guide.option.seeWhatHappened', 'home', 'primary'));
  return turn({ kind: 'happened', lead, options });
}

function groupTurn(input: GuideInput, group: DecisionGroup): GuideTurn {
  const open = openIdsOf(group, input);
  const choices = guideOptions(input, group);
  const compose = composeOptions(input, group);
  const decidable = choices.length > 0;

  const suggestion = input.canDecide ? suggestAnswer(input.books, group, open) : null;
  const tags: GuideText[] = [text(`urgency.label.${group.label}`)];
  if (open.length > 1) tags.push(text('guide.tag.questions', { count: open.length }));
  if (open.length > 1 && group.canApplyToAll) tags.push(text('guide.tag.oneAnswer'));

  // The screen has the why and the figures; the guide says what to do with the question.
  // The suggestion from the data comes first, with where it comes from; without one, the guide says so in one line.
  const lines: GuideLine[] = suggestion
    ? [text(suggestion.key, suggestion.params), text(suggestion.source.key, suggestion.source.params)]
    : decidable || compose.length > 0
      ? [text('guide.suggest.none')]
      : [text('guide.group.oneByOne')];

  const options: GuideOption[] = [];
  if (suggestion) {
    // An answer with nothing typed or picked is the engine's own option, so it keeps its own label.
    const plain = suggestion.value === undefined ? choices.find((choice) => choice.id === suggestion.option) : undefined;
    options.push({
      id: plain ? `choose:${plain.id}` : 'use',
      label: plain ? { raw: plain.label } : text('guide.option.useSuggestion'),
      action: { type: 'choose', groupId: group.id, option: suggestion.option, ...(suggestion.value !== undefined ? { value: suggestion.value } : {}) },
      emphasis: 'primary',
      suggested: true,
    });
    const target = lineageTargetOf(suggestion.evidence);
    if (target) options.push({ id: 'source', label: text('guide.option.openSource'), action: { type: 'lineage', target }, emphasis: 'link' });
  }
  for (const choice of choices) {
    // The suggested answer is already offered above; the same option isn't offered twice.
    if (suggestion && suggestion.value === undefined && choice.id === suggestion.option) continue;
    options.push({
      id: `choose:${choice.id}`,
      label: { raw: choice.label },
      action: { type: 'choose', groupId: group.id, option: choice.id },
      emphasis: suggestion ? 'secondary' : choice.id === group.suggestedOption ? 'primary' : 'secondary',
      ...(!suggestion && choice.id === group.suggestedOption ? { suggested: true } : {}),
    });
  }
  for (const choice of compose) {
    options.push({ id: `compose:${choice.id}`, label: { raw: choice.label }, action: { type: 'compose', groupId: group.id, option: choice.id }, emphasis: 'secondary' });
  }
  if (group.decisionType === 'malformed_vat_id' && input.canDecide) {
    options.push({ id: 'lookup', label: text('guide.option.lookup'), action: { type: 'lookup', groupId: group.id }, emphasis: 'link' });
  }
  if (!decidable && compose.length === 0 && canOpen(input, 'decisions')) options.push(go('review', 'guide.option.openInReview', 'decisions', 'primary', group.id));
  options.push({ id: 'why', label: text('guide.option.why'), action: { type: 'why', groupId: group.id }, emphasis: 'link' });
  if (decidable && canOpen(input, 'decisions')) options.push(go('review', 'guide.option.openInReview', 'decisions', 'link', group.id));
  options.push({ id: 'skip', label: text('guide.option.later'), action: { type: 'skip', groupId: group.id }, emphasis: 'link' });

  return turn({
    kind: 'group',
    groupId: group.id,
    lead: text('guide.group.lead', { title: text(group.titleKey, groupParams(input.books, group)) }),
    lines,
    tags,
    options,
  });
}

/** The first piece of evidence the lineage panel can open: an invoice, a payment or an account. */
function lineageTargetOf(evidence: EvidenceRef[]): GuideLineageTarget | null {
  const found = evidence.find((e) => e.kind !== 'partner');
  return found ? { kind: found.kind as 'invoice' | 'transaction' | 'account', id: found.id } : null;
}

/** The effect of the answer that was picked, before it is confirmed. Null when nothing valid is waiting. */
function confirmTurn(input: GuideInput): GuideTurn | null {
  if (!input.pending) return null;
  const group = input.groups.find((g) => g.id === input.pending!.groupId);
  const option = input.pending.option;
  if (!group) return null;
  const open = openIdsOf(group, input);
  const value = input.pending.value;
  // An answer with a value (a VAT id, a record) comes from a suggestion; the others from the plain options.
  const first = open.length > 0 ? input.books.decisionById.get(open[0]) : undefined;
  const choice =
    value !== undefined
      ? first?.options.find((o) => o.id === option)
      : guideOptions(input, group).find((c) => c.id === option);
  if (!choice) return null;
  const { lines, effects } = effectLines(input.books, open, option, value !== undefined && recordKindFor(first?.type ?? '', option) !== null ? value : undefined);
  if (value !== undefined && recordKindFor(first?.type ?? '', option) === null) lines.unshift(text('guide.confirm.value', { value }));
  return turn({
    kind: 'confirm',
    id: `confirm:${group.id}:${option}`,
    groupId: group.id,
    lead: text('guide.confirm.lead', { option: choice.label, count: open.length }),
    lines,
    amounts: effects.length === 1 ? effectAmounts(effects[0], 'preview') : [],
    options: [
      {
        id: 'confirm',
        label: text('guide.option.confirm'),
        action: { type: 'decide', groupId: group.id, decisionIds: open, option, ...(value !== undefined ? { value } : {}) },
        emphasis: 'primary',
      },
      { id: 'cancel', label: text('guide.option.chooseAnother'), action: { type: 'cancel' }, emphasis: 'secondary' },
    ],
  });
}

function traceTurn(input: GuideInput): GuideTurn {
  const options: GuideOption[] = [
    { id: 'open', label: text('guide.option.openNumber'), action: { type: 'lineage', target: OPEN_RECEIVABLES_TARGET }, emphasis: 'primary' },
  ];
  if (canOpen(input, 'books')) options.push(go('books', 'guide.option.openBooks', 'books', 'secondary'));
  return turn({
    kind: 'trace',
    lead: text('guide.trace.lead'),
    lines: [text('guide.trace.how')],
    options,
  });
}

function handoverTurn(input: GuideInput): GuideTurn {
  const open = openQuestionCount(input);
  const options: GuideOption[] = [];
  if (canOpen(input, 'handover')) options.push(go('handover', 'guide.option.handOver', 'handover', 'primary'));
  if (open > 0 && input.canDecide) {
    options.push({ id: 'resume', label: text('guide.option.backToOpen'), action: { type: 'resume' }, emphasis: options.length === 0 ? 'primary' : 'secondary' });
  }
  return turn({
    kind: 'handover',
    lead: text('guide.handover.lead'),
    lines: [text(open > 0 ? 'guide.handover.open' : 'guide.handover.ready', { count: open })],
    options,
  });
}

function doneTurn(input: GuideInput): GuideTurn {
  const open = openQuestionCount(input);
  const options: GuideOption[] = [];
  if (open > 0 && canOpen(input, 'decisions')) options.push(go('decisions', 'guide.option.seeDecisions', 'decisions', 'primary'));
  else if (canOpen(input, 'home')) options.push(go('home', 'guide.option.seeWhatHappened', 'home', 'primary'));
  return turn({
    kind: 'done',
    lead: text('guide.done.lead'),
    lines: [text(open > 0 ? 'guide.done.waiting' : 'guide.done.nothing', { count: open })],
    options,
  });
}

function signedOffTurn(): GuideTurn {
  return turn({ kind: 'signedOff', lead: text('guide.signedOff.lead'), lines: [text('guide.signedOff.next')] });
}
