// The agent's parts: how a question, an offer, an answer or a briefing becomes A2UI components. Every
// sentence is a string key through `ctx.say`; every figure is cents and a currency for the catalog's `Amount`.
import { toCents } from '../../../data/money';
import { decisionEffect, optionInput, partnerOf, recordKindFor, suggestAnswer, vatIdFlagReason, mailInvoices, replyBy } from '../../../domain';
import type { Suggestion } from '../../../domain';
import type { Decision } from '../../../data/types';
import { LABEL_COLOR, combineEffects, titleParams } from '../../decisions/model';
import { riskNoteKey } from '../../decisions/focus';
import { act, bound, stack, textOf } from './messages';
import { answeredClusters, blockersOf, briefingNumbers, settledIds } from './plan';
import type { Unit } from './plan';
import type { A2uiComponent, AgentContext } from './types';

// ---- shapes the catalog reads -----------------------------------------------------------------------------------------

/** An amount the catalog shows with `Amount`; with a target it opens its lineage. */
export interface AmountShape {
  cents: number;
  currency: string;
  label: string;
  target?: { kind: string; id: string };
}

export interface EvidenceRow {
  label: string;
  text?: string;
  amount?: AmountShape;
}

export const decisionOf = (ctx: AgentContext, id: string): Decision => ctx.books.decisionById.get(id)!;

/** The engine's label of an option of a question. */
export const optionLabel = (ctx: AgentContext, decisionId: string, option: string): string => decisionOf(ctx, decisionId).options.find((o) => o.id === option)?.label ?? option;

export const groupOf = (ctx: AgentContext, groupId: string) => ctx.groups.find((g) => g.id === groupId)!;
export const titleOf = (ctx: AgentContext, groupId: string): string => {
  const group = groupOf(ctx, groupId);
  return ctx.say(group.titleKey, titleParams(ctx.books, group));
};

const countryName = (ctx: AgentContext, code: string | null): string => {
  if (!code) return '';
  try {
    return new Intl.DisplayNames([ctx.wordsLocale ?? ctx.locale], { type: 'region' }).of(code) ?? code;
  } catch {
    return code;
  }
};

// ---- suggestion and what it rests on ------------------------------------------------------------------------------

export const suggestionFor = (ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>): Suggestion | null =>
  ctx.canDecide ? suggestAnswer(ctx.books, groupOf(ctx, unit.groupId), unit.decisionIds) : null;

/** The records a suggestion rests on, as rows: an amount that opens its lineage, an account, or a source row. */
export function evidenceRows(ctx: AgentContext, suggestion: Suggestion): EvidenceRow[] {
  const { books, say } = ctx;
  const rows: EvidenceRow[] = [];
  for (const ref of suggestion.evidence) {
    if (ref.kind === 'invoice') {
      const invoice = books.invoiceById.get(ref.id);
      if (invoice) {
        rows.push({
          label: say('decisions.evidence.invoice', { id: invoice.id }),
          text: invoice.partner_name,
          amount: { cents: toCents(invoice.payment.open.amount), currency: invoice.payment.open.currency, label: say('decisions.evidence.invoice', { id: invoice.id }), target: { kind: 'invoice', id: invoice.id } },
        });
      }
    } else if (ref.kind === 'transaction') {
      const transaction = books.transactionById.get(ref.id);
      if (transaction) {
        rows.push({
          label: say('decisions.evidence.payment', { id: transaction.id }),
          amount: { cents: toCents(transaction.amount.amount), currency: transaction.amount.currency, label: say('decisions.evidence.payment', { id: transaction.id }), target: { kind: 'transaction', id: transaction.id } },
        });
      }
    } else if (ref.kind === 'account') {
      const account = books.accountById.get(ref.id);
      rows.push({ label: say('review.evidence.account'), text: account ? `${ref.id} ${account.name}` : ref.id });
    } else {
      const partner = books.partnerById.get(ref.id);
      if (partner) rows.push({ label: partner.name, text: say('decisions.evidence.sourceRow', { file: partner.source.file, row: partner.source.row, load: partner.source.load }) });
    }
  }
  return rows;
}

/** What an answer does in the books, for every question of the unit. `value` is the record picked, where the answer points at one. */
export function effectOf(ctx: AgentContext, decisionIds: string[], option: string, value?: string) {
  const first = decisionOf(ctx, decisionIds[0]);
  const pick = value !== undefined && recordKindFor(first.type, option) !== null ? { recordId: value } : {};
  return combineEffects(decisionIds.map((id) => decisionEffect(ctx.books, id, option, pick)));
}

// ---- the options of a question --------------------------------------------------------------------------------------

export type Step = { kind: 'preview' } | { kind: 'picker'; record: 'invoice' | 'credit_note' } | { kind: 'composer'; input: 'vatId' | 'country' | 'email' };

/** What choosing an option needs before it can be confirmed: a look at the effect, a record picked, or something typed. */
export function stepFor(ctx: AgentContext, unit: Pick<Unit, 'decisionIds'>, option: string): Step {
  const first = decisionOf(ctx, unit.decisionIds[0]);
  const single = unit.decisionIds.length === 1;
  const input = optionInput(first.type, option);
  if (input !== null && single) return { kind: 'composer', input: input.kind };
  const record = recordKindFor(first.type, option);
  if (record !== null && single) return { kind: 'picker', record };
  return { kind: 'preview' };
}

/** The options a card offers: for a question, all of them; for a whole group, those that need nothing typed or picked. */
export function offeredOptions(ctx: AgentContext, unit: Pick<Unit, 'decisionIds'>) {
  const first = decisionOf(ctx, unit.decisionIds[0]);
  if (unit.decisionIds.length === 1) return first.options;
  return first.options.filter((o) => optionInput(first.type, o.id) === null && unit.decisionIds.every((id) => decisionEffect(ctx.books, id, o.id).status !== 'needsChoice'));
}

// ---- the question card ----------------------------------------------------------------------------------------------

/** Why the VAT id is flagged, from the data and the country's format, in one sentence. */
function flagNote(ctx: AgentContext, decisionId: string): string | null {
  const decision = decisionOf(ctx, decisionId);
  if (decision.type !== 'malformed_vat_id') return null;
  const partnerId = partnerOf(ctx.books, decision);
  const partner = partnerId ? ctx.books.partnerById.get(partnerId) : undefined;
  if (!partner) return null;
  const problem = vatIdFlagReason(partner.vat_id, partner.country);
  return problem ? ctx.say(problem.key, { ...problem.params, countryName: countryName(ctx, partner.country) }) : null;
}

/** The groups a unit's questions still wait for, each once: what the card says it waits on. */
export function waitsFor(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>) {
  const group = groupOf(ctx, unit.groupId);
  const settled = settledIds(ctx);
  const found = unit.decisionIds.flatMap((id) => blockersOf(ctx.groups, group, id, settled));
  return ctx.groups.filter((g) => found.includes(g));
}

export function questionCard(ctx: AgentContext, unit: Unit, selected: string | null): A2uiComponent {
  const { say } = ctx;
  const group = groupOf(ctx, unit.groupId);
  const suggestion = suggestionFor(ctx, unit);
  const single = unit.decisionIds.length === 1;
  const question = group.questions.find((q) => q.decisionId === unit.decisionIds[0])!;
  const offered = offeredOptions(ctx, unit);
  const waits = waitsFor(ctx, unit);

  const suggestedOption = suggestion !== null && offered.some((o) => o.id === suggestion.option) ? suggestion : null;
  const options = [
    ...(suggestedOption
      ? [
          {
            id: suggestedOption.option,
            label: suggestedOption.value === undefined ? optionLabel(ctx, unit.decisionIds[0], suggestedOption.option) : say('guide.option.useSuggestion'),
            suggested: true,
            onPick: act('answer', { option: suggestedOption.option, ...(suggestedOption.value !== undefined ? { value: suggestedOption.value } : {}) }),
          },
        ]
      : []),
    ...offered
      .filter((o) => !(suggestedOption && suggestedOption.value === undefined && o.id === suggestedOption.option))
      .map((o) => ({ id: o.id, label: o.label, suggested: false, onPick: act('choose', { option: o.id }) })),
  ];
  const effect = suggestedOption ? effectOf(ctx, unit.decisionIds, suggestedOption.option, suggestedOption.value) : null;

  return {
    id: 'card',
    component: 'QuestionCard',
    urgency: { key: question.label, label: say(`urgency.label.${question.label}`), tone: LABEL_COLOR[question.label] },
    category: say(`shell.tier.${group.tier}`),
    title: titleOf(ctx, unit.groupId),
    ...(unit.position ? { position: say('review.card.position', { n: unit.position.n, total: unit.position.total }) } : {}),
    ...(single ? { decisionId: unit.decisionIds[0] } : { batchNote: say('review.card.batch', { count: unit.decisionIds.length }) }),
    ...(single && flagNote(ctx, unit.decisionIds[0]) ? { note: flagNote(ctx, unit.decisionIds[0]) } : {}),
    ...(waits.length > 0 ? { waits: { label: say('review.card.waits'), links: waits.map((g) => ({ label: titleOf(ctx, g.id), onPress: act('goTo', { groupId: g.id }) })) } } : {}),
    suggestion: suggestedOption
      ? { sentence: say(suggestedOption.key, suggestedOption.params as Record<string, string | number>), source: say(suggestedOption.source.key, suggestedOption.source.params as Record<string, string | number>), rows: evidenceRows(ctx, suggestedOption) }
      : null,
    noSuggestion: suggestedOption ? null : say('guide.suggest.none'),
    effect,
    options,
    selected,
    moreLabel: say('review.card.other'),
    labels: { skip: say('review.card.skip'), why: say('review.card.why'), whyAnswer: say('review.card.whyAnswer'), effect: say('decisions.effect.title'), rows: say('review.card.rows') },
    onSkip: act('skip'),
    onWhy: act('why'),
    onWhyAnswer: act('whyAnswer'),
  };
}

// ---- the steps after an option was chosen ---------------------------------------------------------------------------

export function previewStep(ctx: AgentContext, unit: Unit, option: string): A2uiComponent {
  return {
    id: 'step',
    component: 'AnswerPreview',
    lead: ctx.say('review.preview.lead', { option: optionLabel(ctx, unit.decisionIds[0], option), count: unit.decisionIds.length }),
    effect: effectOf(ctx, unit.decisionIds, option),
    confirmLabel: ctx.say('review.preview.confirm', { count: unit.decisionIds.length }),
    backLabel: ctx.say('review.preview.back'),
    onConfirm: act('confirm', { option }),
    onBack: act('back'),
  };
}

export function pickerStep(ctx: AgentContext, unit: Unit, option: string, record: 'invoice' | 'credit_note'): A2uiComponent {
  return {
    id: 'step',
    component: 'RecordPicker',
    decisionId: unit.decisionIds[0],
    option,
    title: ctx.say(`decisions.pick.title.${record}`),
    picked: bound('/pick'),
    confirmLabel: ctx.say('review.picker.confirm'),
    backLabel: ctx.say('review.preview.back'),
    onConfirm: act('confirm', { option, value: bound('/pick') }),
    onBack: act('back'),
  };
}

export function composerStep(ctx: AgentContext, unit: Unit, option: string, input: 'vatId' | 'country' | 'email'): { component: A2uiComponent; data: Record<string, unknown> } {
  const { say, books } = ctx;
  const decision = decisionOf(ctx, unit.decisionIds[0]);
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const partnerName = partner?.name ?? '';
  const email = input === 'email';
  const invoiceIds = (partnerId ? (books.invoicesByPartner.get(partnerId) ?? []) : []).map((i) => i.id);
  const listed = mailInvoices(invoiceIds);
  const data: Record<string, unknown> = email
    ? {
        value: '',
        to: ctx.canSeeContactDetails ? (partner?.email ?? '') : '',
        subject: say('guide.mail.malformedVatId.subject', { company: ctx.company }),
        body: say('guide.mail.malformedVatId.body', {
          company: ctx.company,
          partner: partnerName,
          vatId: partner?.vat_id || say('books.unknown'),
          invoices: listed.more > 0 ? say('guide.mail.moreInvoices', { listed: listed.listed.join(', '), more: listed.more }) : listed.listed.join(', '),
          replyBy: new Intl.DateTimeFormat(ctx.wordsLocale ?? ctx.locale, { dateStyle: 'long' }).format(replyBy(ctx.now)),
        }),
      }
    : { value: '', to: '', subject: '', body: '' };
  return {
    data,
    component: {
      id: 'step',
      component: 'Composer',
      kind: input,
      decisionId: unit.decisionIds[0],
      option,
      prompt: say(`guide.overlay.${email ? 'email' : input}.prompt`, { partner: partnerName }),
      effect: effectOf(ctx, unit.decisionIds, option),
      value: bound('/value'),
      to: bound('/to'),
      subject: bound('/subject'),
      body: bound('/body'),
      confirmLabel: say(email ? 'guide.overlay.mail.send' : 'guide.overlay.confirm'),
      backLabel: say('review.preview.back'),
      onConfirm: act('confirm', { option, value: bound('/value'), to: bound('/to'), subject: bound('/subject'), body: bound('/body') }),
      onBack: act('back'),
    },
  };
}

// ---- answered, waiting ---------------------------------------------------------------------------------------------------

export const answeredItem = (id: string, decisionIds: string[]): A2uiComponent => ({
  id,
  component: 'AnsweredItem',
  decisionIds,
  onUndo: act('undo', { decisionIds }),
  onWithdraw: act('withdraw', { decisionIds }),
});

// ---- the briefing ---------------------------------------------------------------------------------------------------------

/** The briefing's rows: Do now, Next and Can wait with their counts, money at risk and minutes, and the way to start. */
export function briefingComponent(ctx: AgentContext, withStart: boolean): A2uiComponent {
  const { say } = ctx;
  const numbers = briefingNumbers(ctx);
  const waiting = Object.keys(ctx.waiting).filter((id) => !(id in ctx.decisions)).length;
  return {
    id: 'brief',
    component: 'Briefing',
    rows: numbers.rows.map((row) => ({
      key: row.urgency,
      label: say(`urgency.label.${row.urgency}`),
      tone: LABEL_COLOR[row.urgency],
      questions: say(row.questions === 1 ? 'review.count.questions.one' : 'review.count.questions', { count: row.questions }),
      amount: row.risk.kind === 'amount' ? { cents: row.risk.amount.cents, currency: row.risk.amount.currency, label: say('review.briefing.atRisk') } : null,
      note: row.risk.kind === 'none' ? say(riskNoteKey(row.risk.reason)) : null,
      minutes: say(row.minutes === 1 ? 'decisions.focus.minutes.one' : 'decisions.focus.minutes', { minutes: row.minutes }),
    })),
    waiting: waiting > 0 ? say('review.briefing.waiting', { count: waiting }) : null,
    ...(withStart && numbers.first ? { startLabel: say('decisions.focus.start', { category: say(`shell.tier.${numbers.first.tier}`) }), onStart: act('start') } : {}),
  };
}

export function briefingComponents(ctx: AgentContext, returning: boolean): A2uiComponent[] {
  const { say } = ctx;
  const numbers = briefingNumbers(ctx);
  const answered = answeredClusters(ctx);
  const children = ['lead', 'brief'];
  const components: A2uiComponent[] = [textOf('lead', say(returning ? 'review.briefing.again' : 'review.briefing.lead', { count: numbers.questions }), 'lead'), briefingComponent(ctx, true)];
  if (answered.length > 0) {
    children.push('answered');
    const total = answered.reduce((sum, cluster) => sum + cluster.ids.length, 0);
    components.push({ id: 'answered', component: 'Fold', label: say('review.answered.fold', { count: total }), children: answered.map((_, i) => `a${i}`) });
    answered.forEach((cluster, i) => components.push(answeredItem(`a${i}`, cluster.ids)));
  }
  return [stack('root', children), ...components];
}
