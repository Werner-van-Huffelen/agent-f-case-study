// The agent's parts: how a question, an offer, an answer or a briefing becomes A2UI components. Every
// sentence is a string key through `ctx.say`; every figure is cents and a currency for the catalog's `Amount`.
import { toCents } from '../../../data/money';
import { candidateRecords, senderMatch, decisionEffect, optionInput, partnerOf, recordKindFor, referencedInvoices, referencedPartners, referencedTransactions, suggestAnswer, vatIdFlagReason, mailInvoices, replyBy } from '../../../domain';
import type { Suggestion } from '../../../domain';
import type { Decision } from '../../../data/types';
import { LABEL_COLOR, combineEffects, titleParams } from '../../decisions/model';
import { riskNoteKey } from '../../decisions/focus';
import { formatDate } from '../../lineage/shared';
import { act, bound, stack } from './messages';
import { answeredClusters, blockersOf, briefingNumbers, settledIds } from './plan';
import type { Unit } from './plan';
import type { A2uiComponent, AgentContext, TypingKind } from './types';

// ---- shapes the catalog reads -----------------------------------------------------------------------------------------

/** An amount the catalog shows with `Amount`; with a target it opens its lineage. */
export interface AmountShape {
  cents: number;
  currency: string;
  label: string;
  target?: { kind: string; id: string; [key: string]: unknown };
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

/** The question as a plain question, for the card's title: its words are the profile's, the names come from the data. */
export const questionOf = (ctx: AgentContext, groupId: string, count = 1): string => {
  const group = groupOf(ctx, groupId);
  return ctx.say(`review.question.${group.kind}`, { ...titleParams(ctx.books, group), count });
};

export const countryName = (ctx: AgentContext, code: string | null): string => {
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
  const pick = value === undefined ? {} : recordKindFor(first.type, option) !== null ? { recordId: value } : { value };
  return combineEffects(decisionIds.map((id) => decisionEffect(ctx.books, id, option, pick)));
}

// ---- asking the customer -----------------------------------------------------------------------------------------

/** The pseudo-option of "Contact <partner>" where the engine has no option for it: it never becomes a decision. */
export const CONTACT = 'contact';

/** The e-mail template a question type has, or null where there is nothing sensible to ask. */
export function contactKind(decisionType: string): 'country' | 'receipt' | 'refund' | 'overpayment' | 'duplicate' | null {
  switch (decisionType) {
    case 'missing_country':
      return 'country';
    case 'unmatched_receipt':
      return 'receipt';
    case 'unexplained_refund':
      return 'refund';
    case 'overpayment':
      return 'overpayment';
    case 'possible_duplicate_partner':
      return 'duplicate';
    default:
      return null;
  }
}

// ---- the options of a question --------------------------------------------------------------------------------------

export type Step = { kind: 'preview' } | { kind: 'picker'; record: 'invoice' | 'credit_note' } | { kind: 'composer'; input: 'vatId' | 'country' | 'email' };

/** What choosing an option needs before it can be confirmed: a look at the effect, a record picked, or something typed. */
export function stepFor(ctx: AgentContext, unit: Pick<Unit, 'decisionIds'>, option: string): Step {
  const first = decisionOf(ctx, unit.decisionIds[0]);
  if (option === CONTACT && unit.decisionIds.length === 1 && contactKind(first.type) !== null) return { kind: 'composer', input: 'email' };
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
  // For a set, the answers the engine picked most often come first (decision 160): with 37 invoices and five
  // accounts, the likely one is the first button, not wherever the export happened to list it.
  const picked = new Map<string, number>();
  for (const id of unit.decisionIds) {
    const option = decisionOf(ctx, id).suggested_option;
    if (option) picked.set(option, (picked.get(option) ?? 0) + 1);
  }
  return first.options
    .filter((o) => optionInput(first.type, o.id) === null && unit.decisionIds.every((id) => decisionEffect(ctx.books, id, o.id).status !== 'needsChoice'))
    .map((o, index) => ({ o, index }))
    .sort((a, b) => (picked.get(b.o.id) ?? 0) - (picked.get(a.o.id) ?? 0) || a.index - b.index)
    .map(({ o }) => o);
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

/** What the partner or record a question is about looks like in the books, as label and text rows. Nothing masked is in them. */
export function detailRows(ctx: AgentContext, decisionId: string): EvidenceRow[] {
  const { say, books } = ctx;
  const decision = decisionOf(ctx, decisionId);
  const unknown = say('decisions.unknown');
  const partners = referencedPartners(books, decision).map((id) => books.partnerById.get(id)!);
  const rows: EvidenceRow[] = [];
  for (const partner of partners) {
    const country = partner.country ? countryName(ctx, partner.country) : unknown;
    if (partners.length > 1) {
      // Each record's number first, so an answer like "Merge into K00004" points at a line you can see (decision 169).
      rows.push({ label: partner.name, text: [partner.id, country, partner.vat_id || unknown, partner.city].filter(Boolean).join(' · ') });
    } else {
      rows.push({ label: say('decisions.evidence.partner.country'), text: country });
      rows.push({ label: say('decisions.evidence.partner.vatId'), text: partner.vat_id || unknown });
      if (partner.city) rows.push({ label: say('decisions.evidence.partner.city'), text: partner.city });
    }
  }
  // A payment: who sent it and what its reference says, the two things a person matches it by (decision 160).
  const transaction = referencedTransactions(books, decision)[0];
  if (transaction && partners.length === 0) {
    // The sender's name is on the payment line already; the row says only whether it is one of your customers.
    if (ctx.canSeeContactDetails && transaction.counterparty_name) {
      // The same rule as the match view (decision 174): exact, the one company it can be, several, or none.
      const match = senderMatch(books, transaction.counterparty_name);
      const list = new Intl.ListFormat(ctx.wordsLocale ?? ctx.locale, { type: 'disjunction' }).format(match.names);
      rows.push({ label: say('review.card.sender'), text: say(`review.card.sender.${match.kind}`, { name: list }) });
    }
    if (ctx.canSeeContactDetails && transaction.reference) rows.push({ label: say('review.card.reference'), text: `“${transaction.reference}”` });
  }
  const invoice = referencedInvoices(books, decision)[0];
  if (invoice && partners.length === 0) {
    rows.push({ label: say('decisions.evidence.date'), text: formatDate(invoice.date, ctx.locale) ?? unknown });
    rows.push({ label: say('decisions.evidence.description'), text: invoice.description ?? unknown });
  }
  return rows;
}

/** One button of the suggestions above the chatbox. */
export interface AnswerButton {
  /** The engine's option. */
  id: string;
  label: string;
  /** Other words that name the same answer when it is typed. */
  aliases: string[];
  suggested: boolean;
  /** What the suggestion carries (a record, an id), when it carries one. */
  value?: string;
}

/** The answers of a unit: the suggested one first, then the others. "Contact <partner>" stands for asking the customer. */
export function answerButtons(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>): AnswerButton[] {
  const { say } = ctx;
  const suggestion = suggestionFor(ctx, unit);
  const offered = offeredOptions(ctx, unit);
  const suggested = suggestion !== null && offered.some((o) => o.id === suggestion.option) ? suggestion : null;
  const partnerId = partnerOf(ctx.books, decisionOf(ctx, unit.decisionIds[0]));
  const partner = partnerId ? ctx.books.partnerById.get(partnerId)?.name : undefined;
  const first = decisionOf(ctx, unit.decisionIds[0]);
  const extra =
    unit.decisionIds.length === 1 && partner && contactKind(first.type) !== null && !offered.some((o) => o.id === 'ask_customer')
      ? [{ id: CONTACT, label: say('review.answer.contact', { partner }), aliases: [], suggested: false }]
      : [];
  const named = (id: string, label: string) => (id === 'ask_customer' && partner ? say('review.answer.contact', { partner }) : label);
  return [
    ...(suggested
      ? [
          {
            id: suggested.option,
            label: suggested.value === undefined ? optionLabel(ctx, unit.decisionIds[0], suggested.option) : say('guide.option.useSuggestion'),
            aliases: [],
            suggested: true,
            ...(suggested.value !== undefined ? { value: suggested.value } : {}),
          },
        ]
      : []),
    ...offered
      .filter((o) => !(suggested && suggested.value === undefined && o.id === suggested.option))
      .map((o) => ({ id: o.id, label: named(o.id, o.label), aliases: named(o.id, o.label) === o.label ? [] : [o.label], suggested: false })),
    ...extra,
  ];
}

/** The kind of value an option of the question needs typed, or null when a click is enough. */
export function inputKind(ctx: AgentContext, decisionId: string, option: string): TypingKind | null {
  const type = decisionOf(ctx, decisionId).type;
  const input = optionInput(type, option);
  if (input?.kind === 'country' || input?.kind === 'vatId') return input.kind;
  return recordKindFor(type, option);
}

/** Why the books don't answer it, said specifically when nothing fits a payment (decision 160). */
function noMatchNote(ctx: AgentContext, unit: Unit): string {
  const decision = decisionOf(ctx, unit.decisionIds[0]);
  const pick = decision.options.find((o) => recordKindFor(decision.type, o.id) !== null);
  if (unit.decisionIds.length === 1 && pick) {
    const best = candidateRecords(ctx.books, decision.id, pick.id, 1)[0];
    if (!best || best.fit === 'possible') return ctx.say(decision.type === 'unmatched_receipt' ? 'review.card.noMatch.invoice' : 'review.card.noMatch.creditNote');
    // The sender's own records exist, but none for this amount (decision 174).
    if (best.fit === 'samePartner') return ctx.say(decision.type === 'unmatched_receipt' ? 'review.card.noMatch.invoiceAmount' : 'review.card.noMatch.creditNoteAmount');
  }
  return ctx.say('guide.suggest.none');
}

/** The card of a question: what it is, what we found and the suggestion with its source. The answers are above the chatbox. */
export function questionCard(ctx: AgentContext, unit: Unit): A2uiComponent {
  const { say } = ctx;
  const group = groupOf(ctx, unit.groupId);
  const suggestion = suggestionFor(ctx, unit);
  const single = unit.decisionIds.length === 1;
  const question = group.questions.find((q) => q.decisionId === unit.decisionIds[0])!;
  const offered = offeredOptions(ctx, unit);
  const waits = waitsFor(ctx, unit);
  const suggestedOption = suggestion !== null && offered.some((o) => o.id === suggestion.option) ? suggestion : null;
  const details = single ? detailRows(ctx, unit.decisionIds[0]) : [];

  return {
    id: 'card',
    component: 'QuestionCard',
    urgency: { key: question.label, label: say(`urgency.label.${question.label}`), tone: LABEL_COLOR[question.label] },
    category: say(`shell.tier.${group.tier}`),
    tier: group.tier,
    title: questionOf(ctx, unit.groupId, unit.decisionIds.length),
    ...(unit.position ? { position: say('review.card.position', { n: unit.position.n, total: unit.position.total }) } : {}),
    ...(single ? { decisionId: unit.decisionIds[0] } : { batchNote: say('review.card.batch', { count: unit.decisionIds.length }) }),
    ...(single && flagNote(ctx, unit.decisionIds[0]) ? { note: flagNote(ctx, unit.decisionIds[0]) } : {}),
    ...(waits.length > 0 ? { waits: { label: say('review.card.waits'), links: waits.map((g) => ({ label: titleOf(ctx, g.id), onPress: act('goTo', { groupId: g.id }) })) } } : {}),
    details,
    suggestion: suggestedOption
      ? { sentence: say(suggestedOption.key, suggestedOption.params as Record<string, string | number>), source: say(suggestedOption.source.key, suggestedOption.source.params as Record<string, string | number>) }
      : null,
    noSuggestion: suggestedOption ? null : noMatchNote(ctx, unit),
    recordsLabel: say('review.card.records'),
    onRecords: act('records', { decisionIds: unit.decisionIds }),
  };
}

// ---- the steps after an option was chosen ---------------------------------------------------------------------------

export function previewStep(ctx: AgentContext, unit: Unit, option: string, given?: { value: string; display: string }): A2uiComponent {
  return {
    id: 'step',
    component: 'AnswerPreview',
    lead: given ? ctx.say('review.preview.leadValue', { value: given.display }) : ctx.say('review.preview.lead', { option: optionLabel(ctx, unit.decisionIds[0], option), count: unit.decisionIds.length }),
    effect: effectOf(ctx, unit.decisionIds, option, given?.value),
    confirmLabel: ctx.say('review.preview.confirm', { count: unit.decisionIds.length }),
    backLabel: ctx.say('review.preview.back'),
    onConfirm: act('confirm', { option, ...(given ? { value: given.value } : {}) }),
    onBack: act('back'),
  };
}

/** The e-mail to the customer, as the simulated composer in the thread (nothing is sent). */
export function composerStep(ctx: AgentContext, unit: Unit, option: string): { component: A2uiComponent; data: Record<string, unknown> } {
  const { say, books } = ctx;
  const decision = decisionOf(ctx, unit.decisionIds[0]);
  const partnerId = partnerOf(books, decision);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const partnerName = partner?.name ?? '';
  const invoiceIds = (partnerId ? (books.invoicesByPartner.get(partnerId) ?? []) : []).map((i) => i.id);
  const listed = mailInvoices(invoiceIds);
  const kind = option === CONTACT ? contactKind(decision.type) : null;
  const replyDate = new Intl.DateTimeFormat(ctx.wordsLocale ?? ctx.locale, { dateStyle: 'long' }).format(replyBy(ctx.now));
  const data: Record<string, unknown> = {
    value: '',
    to: ctx.canSeeContactDetails ? (partner?.email ?? '') : '',
    subject: kind ? say(`review.mail.${kind}.subject`, { company: ctx.company, partner: partnerName }) : say('guide.mail.malformedVatId.subject', { company: ctx.company }),
    body: kind ? say(`review.mail.${kind}.body`, { company: ctx.company, partner: partnerName, replyBy: replyDate }) : say('guide.mail.malformedVatId.body', {
      company: ctx.company,
      partner: partnerName,
      vatId: partner?.vat_id || say('books.unknown'),
      invoices: listed.more > 0 ? say('guide.mail.moreInvoices', { listed: listed.listed.join(', '), more: listed.more }) : listed.listed.join(', '),
      replyBy: new Intl.DateTimeFormat(ctx.wordsLocale ?? ctx.locale, { dateStyle: 'long' }).format(replyBy(ctx.now)),
    }),
  };
  return {
    data,
    component: {
      id: 'step',
      component: 'Composer',
      kind: 'email',
      decisionId: unit.decisionIds[0],
      option,
      prompt: say('guide.overlay.email.prompt', { partner: partnerName }),
      ...(option === CONTACT ? {} : { effect: effectOf(ctx, unit.decisionIds, option) }),
      value: bound('/value'),
      to: bound('/to'),
      subject: bound('/subject'),
      body: bound('/body'),
      confirmLabel: say('guide.overlay.mail.send'),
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
export function briefingComponent(ctx: AgentContext, withStart: boolean, title?: string): A2uiComponent {
  const { say } = ctx;
  const numbers = briefingNumbers(ctx);
  const minutes = numbers.rows.reduce((n, row) => n + row.minutes, 0);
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
    waiting: waiting > 0 ? say(waiting === 1 ? 'review.briefing.waiting.one' : 'review.briefing.waiting', { count: waiting }) : null,
    ...(withStart && numbers.first ? { startLabel: say('review.start'), onStart: act('start') } : {}),
    // The title inside the card and the total beside it (decision 172).
    ...(title ? { title, total: say('review.briefing.total', { minutes }) } : {}),
  };
}

export function briefingComponents(ctx: AgentContext, returning: boolean): A2uiComponent[] {
  const { say } = ctx;
  const numbers = briefingNumbers(ctx);
  const answered = answeredClusters(ctx);
  const children = ['brief'];
  const components: A2uiComponent[] = [briefingComponent(ctx, true, say(returning ? 'review.briefing.again' : 'review.briefing.lead', { count: numbers.questions }))];
  if (answered.length > 0) {
    children.push('answered');
    const total = answered.reduce((sum, cluster) => sum + cluster.ids.length, 0);
    components.push({ id: 'answered', component: 'Fold', label: say('review.answered.fold', { count: total }), children: answered.map((_, i) => `a${i}`) });
    answered.forEach((cluster, i) => components.push(answeredItem(`a${i}`, cluster.ids)));
  }
  return [stack('root', children), ...components];
}
