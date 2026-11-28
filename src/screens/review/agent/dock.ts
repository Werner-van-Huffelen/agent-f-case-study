// What sits around the chatbox. Above it: the answers to the question at hand, as buttons. Under it: the
// questions about the task. Both are A2UI surfaces the agent rewrites every turn, so every button is an
// action. This file also reads what is typed: an answer, a value that fits, or neither (then it is a question).
import { checkVatId, candidateRecords } from '../../../domain';
import { toCents } from '../../../data/money';
import { answerButtons, countryName, decisionOf, inputKind, suggestionFor } from './build';
import { countryNamed, plain, suggestCountries } from './countries';
import { act, stack } from './messages';
import type { Unit } from './plan';
import type { A2uiComponent, AgentAction, AgentContext, Completion, ComposerSpec, LiveQuestion, Memory } from './types';

export const ANSWERS = 'answers';
export const CONTEXT = 'context';

export const unitOf = (live: LiveQuestion): Unit => ({ groupId: live.groupId, decisionIds: live.decisionIds, batch: live.batch, position: live.position });

/** Whether the person can answer here at all. */
const answering = (ctx: AgentContext): boolean => ctx.canDecide && !ctx.signedOff;

// ---- above the chatbox ----------------------------------------------------------------------------------------------------

interface Button {
  label: string;
  hierarchy: 'cta' | 'secondary';
  onPress: unknown;
  focus?: boolean;
}

/** The answers to the question at hand; for a one-go offer its two choices; nothing when nothing is asked. */
export function answersDock(ctx: AgentContext, memory: Memory): A2uiComponent[] {
  const { say } = ctx;
  const buttons: Button[] = [];
  const live = memory.live;
  const skip: Button = { label: say('review.ask.skip'), hierarchy: 'secondary', onPress: act('skip', { said: say('review.ask.skip') }) };
  if (answering(ctx) && live) {
    if (live.stage === 'card') {
      const unit = unitOf(live);
      // On a set, every answer says it is for all of them (decision 160).
      const forAll = (label: string) => (unit.decisionIds.length > 1 ? say('review.answer.forAll', { label, count: unit.decisionIds.length }) : label);
      for (const raw of answerButtons(ctx, unit)) {
        const button = { ...raw, label: forAll(raw.label) };
        buttons.push(
          button.suggested
            ? { label: button.label, hierarchy: 'cta', focus: true, onPress: act('answer', { option: button.id, said: button.label, ...(button.value !== undefined ? { value: button.value } : {}) }) }
            : { label: button.label, hierarchy: 'secondary', onPress: act('choose', { option: button.id, said: button.label }) },
        );
      }
      // A set can also be answered one question at a time (decision 190).
      if (live.batch && unit.decisionIds.length > 1) buttons.push({ label: say('review.offer.apart'), hierarchy: 'secondary', onPress: act('oneByOne', { said: say('review.offer.apart') }) });
    } else if (live.stage === 'typing') {
      buttons.push({ label: say('review.preview.back'), hierarchy: 'secondary', onPress: act('back') });
    }
    buttons.push(skip);
  } else if (answering(ctx) && memory.phase === 'offers') {
    for (const offer of offerButtons(ctx, memory)) buttons.push({ label: offer.label, hierarchy: 'secondary', onPress: act(offer.name, { ...offer.context, said: offer.label }) });
  }
  if (buttons.length === 0) return [stack('root', [])];
  const first = buttons.findIndex((b) => b.focus);
  return [
    stack('root', ['group']),
    { id: 'group', component: 'Suggestions', label: say('review.dock.answers'), buttons: buttons.map((b, i) => ({ label: b.label, hierarchy: b.hierarchy, onPress: b.onPress, focus: first === -1 ? i === 0 : b.focus === true })) },
  ];
}

/** The two choices of each one-go offer on the table. */
function offerButtons(ctx: AgentContext, memory: Memory): { label: string; name: string; context: Record<string, unknown> }[] {
  return memory.offers.flatMap((offer) => [
    { label: ctx.say(`review.offer.accept.${ctx.books.decisionById.get(offer.decisionIds[0])!.type}`, { count: offer.decisionIds.length }), name: 'offerAccept', context: { offerId: offer.id } },
    { label: ctx.say('review.offer.apart'), name: 'offerApart', context: { offerId: offer.id } },
  ]);
}

// ---- under the chatbox --------------------------------------------------------------------------------------------------------

export type Chip = 'whyFirst' | 'whySuggestion' | 'changes' | 'left' | 'records' | 'candidates' | 'format' | 'answered';

/** The questions that fit the task: a one-go offer, a payment that needs an invoice picked, a VAT id, the briefing, the end. */
export function chipsFor(ctx: AgentContext, memory: Memory): Chip[] {
  if (!answering(ctx)) return [];
  const live = memory.live;
  if (live) {
    const withSuggestion = suggestionFor(ctx, unitOf(live)) !== null;
    const type = decisionOf(ctx, live.decisionIds[0]).type;
    if (live.stage === 'typing' && live.option !== null && ['invoice', 'credit_note'].includes(inputKind(ctx, live.decisionIds[0], live.option) ?? '')) return ['candidates', 'whyFirst', 'changes', 'records'];
    if (type === 'malformed_vat_id') return ['format', 'whyFirst', ...(withSuggestion ? (['whySuggestion'] as const) : []), 'records', 'left'];
    return ['whyFirst', ...(withSuggestion ? (['whySuggestion'] as const) : []), 'changes', 'left', 'records'];
  }
  if (memory.phase === 'offers') return ['whySuggestion', 'changes', 'left'];
  if (memory.phase === 'end') return ['left', 'answered'];
  return ['left', 'whyFirst'];
}

export function contextDock(ctx: AgentContext, memory: Memory): A2uiComponent[] {
  const chips = chipsFor(ctx, memory);
  if (chips.length === 0) return [stack('root', [])];
  return [
    stack('root', ['chips']),
    { id: 'chips', component: 'ContextQuestions', label: ctx.say('review.ask.chips'), questions: chips.map((intent) => ({ label: ctx.say(`review.ask.${intent}`), onPress: act('ask', { intent, said: ctx.say(`review.ask.${intent}`) }) })) },
  ];
}

// ---- the chatbox ---------------------------------------------------------------------------------------------------------------

/** The placeholder says what can be typed, and the chatbox suggests while a value is awaited. */
export function composerOf(ctx: AgentContext, memory: Memory): ComposerSpec {
  const { say } = ctx;
  const live = memory.live;
  if (!answering(ctx) || !live) return { placeholder: say('review.ask.placeholder'), typing: null };
  if (live.stage === 'typing' && live.option !== null) {
    const kind = inputKind(ctx, live.decisionIds[0], live.option);
    if (kind !== null) return { placeholder: say(`review.typing.${kind}`), typing: kind };
  }
  const kind = live.decisionIds.length === 1 ? decisionOf(ctx, live.decisionIds[0]).options.map((o) => inputKind(ctx, live.decisionIds[0], o.id)).find((k) => k !== null) : undefined;
  return { placeholder: say(`review.placeholder.${kind ?? 'question'}`), typing: null };
}

const MAX_SUGGESTIONS = 6;

/** What the chatbox suggests for what has been typed, while it waits for a value. */
export function completionsFor(ctx: AgentContext, memory: Memory, text: string): { options: Completion[]; hint: string | null } {
  const live = memory.live;
  const none = { options: [], hint: null };
  if (!answering(ctx) || !live || live.stage !== 'typing' || live.option === null) return none;
  const kind = inputKind(ctx, live.decisionIds[0], live.option);
  const wanted = plain(text);
  if (kind === 'country') {
    return { options: suggestCountries(ctx.wordsLocale ?? ctx.locale, text, MAX_SUGGESTIONS).map((c) => ({ value: c.code, label: c.name, detail: c.code })), hint: null };
  }
  if (kind === 'vatId') {
    if (wanted === '') return none;
    const check = checkVatId(text, partnerCountry(ctx, live));
    return check.valid ? { options: [{ value: check.value, label: check.value }], hint: null } : { options: [], hint: ctx.say(check.problem.key, { ...check.problem.params, countryName: countryName(ctx, partnerCountry(ctx, live)) }) };
  }
  if (kind === 'invoice' || kind === 'credit_note') {
    const ranked = candidateRecords(ctx.books, live.decisionIds[0], live.option);
    const daysApart = (days: number) => ctx.say(days === 0 ? 'review.fit.sameDay' : days === 1 ? 'review.fit.days.one' : 'review.fit.days', { count: days });
    // Each candidate says how it fits; when none fits by amount or sender, the list says so first (decision 160).
    const fitOf = (c: (typeof ranked)[number]) =>
      [c.samePartner ? ctx.say('review.fit.samePartner') : null, c.exactAmount ? ctx.say('review.fit.sameAmount') : null, c.dayGap !== null ? daysApart(Math.round(c.dayGap)) : null] // check-allow: days between dates, not money
        .filter(Boolean)
        .join(' · ');
    const options = ranked
      .map((candidate) => ({ candidate, invoice: ctx.books.invoiceById.get(candidate.recordId)! }))
      .filter(({ invoice }) => wanted === '' || plain(`${invoice.id} ${invoice.partner_name}`).includes(wanted))
      .slice(0, MAX_SUGGESTIONS)
      .map(({ candidate, invoice }): Completion => ({
        value: invoice.id,
        label: invoice.id,
        detail: `${invoice.partner_name} · ${fitOf(candidate)}`,
        amount: { cents: toCents(invoice.payment.open.amount), currency: invoice.payment.open.currency, label: invoice.id },
      }));
    const noneFits = ranked.length > 0 && ranked[0].fit === 'possible';
    return { options, hint: noneFits && wanted === '' ? ctx.say(kind === 'invoice' ? 'review.fit.none.invoice' : 'review.fit.none.creditNote') : null };
  }
  return none;
}

const partnerCountry = (ctx: AgentContext, live: LiveQuestion): string | null => {
  const decision = decisionOf(ctx, live.decisionIds[0]);
  const id = decision.references.find((r) => r.partner)?.partner;
  return (id ? ctx.books.partnerById.get(id)?.country : null) ?? null;
};

// ---- what is typed ------------------------------------------------------------------------------------------------------------------

/** A value typed for an option that needs one: its code and how it reads, or null when it doesn't fit. */
export function valueFor(ctx: AgentContext, live: Pick<LiveQuestion, 'decisionIds' | 'groupId' | 'batch' | 'position'>, option: string, text: string): { value: string; display: string } | null {
  const kind = inputKind(ctx, live.decisionIds[0], option);
  if (kind === null || live.decisionIds.length !== 1) return null;
  if (kind === 'country') {
    const found = countryNamed(ctx.wordsLocale ?? ctx.locale, text);
    return found ? { value: found.code, display: found.name } : null;
  }
  if (kind === 'vatId') {
    const decision = decisionOf(ctx, live.decisionIds[0]);
    const id = decision.references.find((r) => r.partner)?.partner;
    const check = checkVatId(text, (id ? ctx.books.partnerById.get(id)?.country : null) ?? null);
    return check.valid ? { value: check.value, display: check.value } : null;
  }
  const wanted = plain(text).replace(/\s+/g, '');
  const fit = candidateRecords(ctx.books, live.decisionIds[0], option).find((c) => plain(c.recordId).replace(/\s+/g, '') === wanted);
  return fit ? { value: fit.recordId, display: fit.recordId } : null;
}

/**
 * What a typed text means when it answers: the same action its button would send. A text that names an answer
 * answers it; one that is a country, a VAT id or an invoice number that fits gives that value. Anything else is a
 * question, and null here.
 */
export function answerFor(ctx: AgentContext, memory: Memory, text: string): AgentAction | null {
  if (!answering(ctx)) return null;
  const wanted = plain(text);
  if (wanted === '') return null;
  const live = memory.live;
  const make = (name: string, context: Record<string, unknown>): AgentAction => ({ name, surfaceId: live?.surfaceId ?? ANSWERS, context: { ...context, said: text.trim() } });
  if (live) {
    if (live.stage === 'preview' || live.stage === 'composer') {
      return live.stage === 'preview' && wanted === plain(ctx.say('review.preview.confirm', { count: live.decisionIds.length })) && live.option !== null ? make('confirm', { option: live.option, ...(live.value !== null ? { value: live.value } : {}) }) : null;
    }
    const unit = unitOf(live);
    if (live.batch && unit.decisionIds.length > 1 && wanted === plain(ctx.say('review.offer.apart'))) return make('oneByOne', {});
    for (const button of answerButtons(ctx, unit)) {
      if (![button.label, ...button.aliases].some((label) => plain(label) === wanted)) continue;
      if (button.suggested) return make('answer', { option: button.id, ...(button.value !== undefined ? { value: button.value } : {}) });
      return make('choose', { option: button.id });
    }
    const options = live.stage === 'typing' && live.option !== null ? [live.option] : decisionOf(ctx, live.decisionIds[0]).options.map((o) => o.id);
    for (const option of options) {
      const given = valueFor(ctx, live, option, text);
      if (given) return make('give', { option, value: given.value });
    }
    return null;
  }
  if (memory.phase === 'offers') {
    const found = offerButtons(ctx, memory).find((button) => plain(button.label) === wanted);
    return found ? make(found.name, found.context) : null;
  }
  return null;
}
