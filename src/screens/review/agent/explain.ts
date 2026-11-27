// What the context questions say (Q22, decision #128). A context question adds what the card doesn't: the
// agent explains, in plain sentences, which records an answer touches, what the answer does to them, what it
// means for VAT under the rule that applies, what the data can't tell, and what happens next. Every figure is
// worked out from the books when the question is asked and travels as cents and a currency, so the catalog
// shows it with `Amount` and it opens its lineage. Every sentence is a string key through `ctx.say`.
import { sumCents, toCents } from '../../../data/money';
import type { Decision, Invoice } from '../../../data/types';
import {
  candidateRecords,
  checkVatId,
  consequenceReasonKey,
  decisionEffect,
  domesticCountries,
  isEuCountry,
  isZeroRated,
  partnerOf,
  referencedInvoices,
  referencedPartners,
  referencedTransactions,
  sameVatTreatment,
  standardVatRate,
  supplyRule,
  transactionExcess,
  vatIdCountry,
  vatIdFlagReason,
  vatIdPrefix,
} from '../../../domain';
import type { DecisionGroup, Suggestion } from '../../../domain';
import { formatDate } from '../../lineage/shared';
import { LABEL_COLOR } from '../../decisions/model';
import { selectionTarget } from '../../books/shared/selection';
import { CONTACT, countryName, decisionOf, effectOf, groupOf, optionLabel, titleOf, waitsFor } from './build';
import type { AmountShape } from './build';
import type { Unit } from './plan';
import { act } from './messages';
import type { AgentContext, Explained, ExplanationParagraph, ExplanationPart, GlanceSpec } from './types';

// ---- writing --------------------------------------------------------------------------------------------------

const MARK = '\u0001';

/** The engine asks for a review of a booking below this confidence (its README). */
const REVIEW_BELOW = 0.8;

type Params = Record<string, string | number>;

/**
 * Writes the paragraphs of an explanation. An amount goes into a sentence as a marker, so the sentence is
 * written in the profile's words with the figure in its place; `paragraph` then cuts the text at the markers
 * and puts the amount there.
 */
class Tell {
  private readonly amounts = new Map<string, AmountShape>();
  constructor(readonly ctx: AgentContext) {}

  say(key: string, params?: Params): string {
    return this.ctx.say(key, params);
  }

  /** An amount to put in a sentence. */
  money(cents: number, currency: string, labelKey: string, target?: { kind: string; id: string }, labelParams?: Params): string {
    const name = `m${this.amounts.size}`;
    this.amounts.set(name, { cents, currency, label: this.ctx.say(labelKey, labelParams), ...(target ? { target } : {}) });
    return `${MARK}${name}${MARK}`;
  }

  /** What the answer does: the paragraph is kept, so the short answer can lean on it. */
  doesPara: ExplanationParagraph | null = null;
  does(...sentences: (string | false | null | undefined)[]): ExplanationParagraph | null {
    this.doesPara = this.paragraph(...sentences);
    return this.doesPara;
  }

  paragraph(...sentences: (string | false | null | undefined)[]): ExplanationParagraph | null {
    const text = sentences.filter((s): s is string => typeof s === 'string' && s !== '').join(' ');
    if (text === '') return null;
    const parts: ExplanationPart[] = [];
    text.split(new RegExp(`${MARK}(m\\d+)${MARK}`)).forEach((piece, index) => {
      if (index % 2 === 0) {
        if (piece !== '') parts.push({ text: piece });
      } else {
        const amount = this.amounts.get(piece);
        if (amount) parts.push({ amount });
      }
    });
    return { parts };
  }
}

/** The first sentence of a paragraph, and what is left of it (an amount inside the sentence stays with it). */
function firstSentence(paragraph: ExplanationParagraph): [ExplanationParagraph, ExplanationParagraph | null] {
  const end = /[.!?](?=\s|$)/;
  for (let i = 0; i < paragraph.parts.length; i += 1) {
    const part = paragraph.parts[i];
    if (!('text' in part)) continue;
    const match = end.exec(part.text);
    if (!match) continue;
    const cut = match.index + 1;
    const head = [...paragraph.parts.slice(0, i), { text: part.text.slice(0, cut) }];
    const tail = [{ text: part.text.slice(cut).trimStart() }, ...paragraph.parts.slice(i + 1)].filter((p) => !('text' in p) || p.text !== '');
    return [{ parts: head }, tail.length > 0 ? { parts: tail } : null];
  }
  return [paragraph, null];
}

/** Sets the paragraphs of a fold: a lead line first, the detail at the end smaller and muted (decision #134). */
function styled(paragraphs: ExplanationParagraph[]): ExplanationParagraph[] {
  return paragraphs.map((p, i) => ({ ...p, variant: i === 0 ? 'lead' : paragraphs.length >= 4 && i >= paragraphs.length - 2 ? 'muted' : 'body' }));
}

const present = (list: (ExplanationParagraph | null)[]): ExplanationParagraph[] => list.filter((p): p is ExplanationParagraph => p !== null);

/** What the answer in play is. `option` is null when nothing is in play and there is no suggestion. */
export interface Answer {
  option: string | null;
  value?: string;
}

interface Facts {
  ctx: AgentContext;
  t: Tell;
  ids: string[];
  group: DecisionGroup;
  first: Decision;
  answer: Answer;
}

const base = (ctx: AgentContext) => ctx.books.baseCurrency;
const day = (ctx: AgentContext, iso: string): string => formatDate(iso, ctx.locale) ?? iso;
const list = (ctx: AgentContext, items: string[]): string => new Intl.ListFormat(ctx.wordsLocale ?? ctx.locale, { style: 'long', type: 'conjunction' }).format(items);
const percent = (ctx: AgentContext, fraction: number): string => new Intl.NumberFormat(ctx.locale, { style: 'percent', maximumFractionDigits: 0 }).format(fraction);
const decimal = (ctx: AgentContext, value: number): string => new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 1 }).format(value);
/** How long a check takes, in words: "less than a minute", "1 minute", "3 minutes". */
const minutesIn = (t: Tell, ctx: AgentContext, minutes: number): string => (minutes < 1 ? t.say('review.explain.minutes.less') : t.say(minutes === 1 ? 'review.explain.minutes.one' : 'review.explain.minutes', { count: decimal(ctx, minutes) }));
const whole = (ctx: AgentContext, value: number): string => new Intl.NumberFormat(ctx.locale, { maximumFractionDigits: 0 }).format(value);
const accountName = (ctx: AgentContext, id: string): string => ctx.books.accountById.get(id)?.name ?? id;

/** Net, VAT and gross of invoices as booked, in cents of the base currency; credit notes carry their own sign. */
function totals(ctx: AgentContext, invoices: Invoice[]) {
  const own = invoices.filter((i) => i.booked.net.currency === base(ctx));
  return {
    count: invoices.length,
    net: sumCents(own.map((i) => toCents(i.booked.net.amount))),
    vat: sumCents(own.map((i) => toCents(i.booked.vat.amount))),
    gross: sumCents(own.map((i) => toCents(i.booked.gross.amount))),
  };
}

/** What the lineage panel opens for a sum: the invoice when it is one, else exactly the records the sum adds up. */
type Target = { kind: string; id: string; [key: string]: unknown };
function sumTarget(invoices: Invoice[], measure: 'net' | 'vat' | 'gross' | 'difference'): Target | undefined {
  if (invoices.length === 0) return undefined;
  if (invoices.length === 1) return { kind: 'invoice', id: invoices[0].id };
  return selectionTarget('records', { invoiceIds: invoices.map((i) => i.id) }, measure) as Target;
}

/** The same for payments: the payment when it is one, else exactly these payments, with what each paid too much. */
function paymentsTarget(ids: string[]): Target | undefined {
  if (ids.length === 0) return undefined;
  if (ids.length === 1) return { kind: 'transaction', id: ids[0] };
  return selectionTarget('records', { transactionIds: ids }, 'excess') as Target;
}

const span = (invoices: Invoice[]): { from: string; to: string } => {
  const dates = invoices.map((i) => i.date).sort();
  return { from: dates[0] ?? '', to: dates[dates.length - 1] ?? '' };
};

/** What the effect can't tell, in the engine's own reasons (the VAT ones are said in the explanation itself). */
function unknownLines(f: Facts, skip: string[] = []): string[] {
  const { option, value } = f.answer;
  if (option === null || option === CONTACT) return [];
  const effect = effectOf(f.ctx, f.ids, option, value);
  return effect.unknownKeys.filter((key) => key !== 'effect.unknown.vatTreatment' && key !== 'effect.unknown.vatIdValidation' && !skip.includes(key)).map((key) => f.ctx.say(key));
}

const engineNote = (f: Facts): string | null => (f.first.why_suggested ? f.t.say('review.explain.engineNote', { why: f.first.why_suggested }) : null);

// ---- what the partner's books look like (shared by the country and the VAT id) ------------------------------------

function partnerTouches(f: Facts, partnerId: string | undefined): { invoices: Invoice[]; paragraph: (ExplanationParagraph | null) } {
  const { ctx, t } = f;
  const partner = partnerId ? ctx.books.partnerById.get(partnerId) : undefined;
  const invoices = partnerId ? (ctx.books.invoicesByPartner.get(partnerId) ?? []) : [];
  const name = partner?.name ?? '';
  if (invoices.length === 0) return { invoices, paragraph: t.paragraph(t.say('review.explain.partner.none', { partner: name })) };
  const sum = totals(ctx, invoices);
  const { from, to } = span(invoices);
  const net = t.money(sum.net, base(ctx), 'review.explain.label.net', sumTarget(invoices, 'net'));
  const vat = t.money(sum.vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));
  const largest = invoices.length > 1 ? [...invoices].sort((a, b) => Math.abs(toCents(b.booked.gross.amount)) - Math.abs(toCents(a.booked.gross.amount)))[0] : undefined;
  return {
    invoices,
    paragraph: t.paragraph(
      invoices.length === 1 ? t.say('review.explain.partner.one', { partner: name, from: day(ctx, from), net, vat }) : t.say('review.explain.partner.many', { partner: name, count: invoices.length, from: day(ctx, from), to: day(ctx, to), net, vat }),
      largest && t.say('review.explain.partner.largest', { id: largest.id, gross: t.money(toCents(largest.booked.gross.amount), largest.booked.gross.currency, 'review.explain.label.invoice', { kind: 'invoice', id: largest.id }, { id: largest.id }) }),
    ),
  };
}

/** What the VAT id in the books says next to the country in play: it fits, it doesn't, or there is none. */
function idSentence(f: Facts, vatId: string, country: string | null, awayFromGermany: boolean): string | null {
  const { ctx, t } = f;
  if (vatId.trim() === '') return t.say('review.explain.id.none');
  const prefix = vatIdPrefix(vatId);
  const idCountry = vatIdCountry(vatId);
  if (prefix === null || idCountry === null) return t.say('review.explain.id.notAnId', { value: vatId });
  if (country === null) return t.say('review.explain.id.hint', { prefix, idCountry: countryName(ctx, idCountry) });
  const named = countryName(ctx, country);
  if (idCountry === country) return checkVatId(vatId, country).valid ? t.say('review.explain.id.fits', { prefix, country: named }) : t.say('review.explain.id.fitsBadFormat', { prefix, country: named });
  return t.say(awayFromGermany ? 'review.explain.id.conflictRate' : 'review.explain.id.conflict', { prefix, country: named });
}

// ---- a missing country ----------------------------------------------------------------------------------------------

function missingCountry(f: Facts): ExplanationParagraph[] {
  const { ctx, t, first, answer } = f;
  const partnerId = partnerOf(ctx.books, first);
  const partner = partnerId ? ctx.books.partnerById.get(partnerId) : undefined;
  const { invoices, paragraph } = partnerTouches(f, partnerId);
  const country = answer.option === null ? null : answer.option === 'other' ? (answer.value ?? null) : answer.option;
  const rule = country === null ? null : supplyRule(ctx.books, country);
  const domestic = list(ctx, [...domesticCountries(ctx.books)].map((code) => countryName(ctx, code)));
  const named = country === null ? '' : countryName(ctx, country);
  const withVat = invoices.filter((i) => toCents(i.booked.vat.amount) !== 0);
  const vat = () => t.money(totals(ctx, invoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));

  const does =
    rule === null
      ? t.say('review.explain.country.does.any', { partner: partner?.name ?? '', domestic })
      : rule === 'domestic'
        ? invoices.length - withVat.length === 0
          ? t.say('review.explain.country.does.domesticOk', { country: named })
          : t.say('review.explain.country.does.domesticSome', { country: named, zero: invoices.length - withVat.length })
        : withVat.length === 0
          ? t.say('review.explain.country.does.awayNone', { country: named })
          : withVat.length === invoices.length
            ? t.say(invoices.length === 1 ? 'review.explain.country.does.awayAllOne' : 'review.explain.country.does.awayAll', { country: named, count: invoices.length, domestic })
            : t.say('review.explain.country.does.awaySome', { country: named, marked: withVat.length, count: invoices.length, domestic });

  const means =
    rule === null
      ? t.say('review.explain.country.means.any', { domestic, vat: vat() })
      : t.say(`review.explain.country.means.${rule}`, { country: named, domestic, vat: vat() });

  const conflict = partner ? idSentence(f, partner.vat_id, country, rule === 'intraCommunity') : null;

  return present([
    paragraph,
    t.does(does),
    t.paragraph(means, conflict),
    t.paragraph(t.say(`review.explain.country.unknown.${rule ?? 'any'}`), ...unknownLines(f, ['effect.unknown.vatTreatment'])),
    t.paragraph(t.say(rule === null ? 'review.explain.country.next.any' : rule === 'domestic' ? 'review.explain.country.next.domestic' : 'review.explain.country.next.away')),
  ]);
}

/** The short answer for a country: what is set, how many invoices are marked, and what depends on it (decision #133). */
function missingCountryShort(f: Facts): { short: ExplanationParagraph; glance: GlanceSpec } | null {
  const { ctx, t, first, answer } = f;
  const partnerId = partnerOf(ctx.books, first);
  const invoices = partnerId ? (ctx.books.invoicesByPartner.get(partnerId) ?? []) : [];
  const country = answer.option === null ? null : answer.option === 'other' ? (answer.value ?? null) : answer.option;
  const rule = country === null ? null : supplyRule(ctx.books, country);
  const domestic = list(ctx, [...domesticCountries(ctx.books)].map((code) => countryName(ctx, code)));
  const vat = () => t.money(totals(ctx, invoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));
  const withVat = invoices.filter((i) => toCents(i.booked.vat.amount) !== 0).length;
  if (country === null || rule === null) {
    return { short: t.paragraph(t.say('review.explain.country.short.any', { domestic })) as ExplanationParagraph, glance: { pairs: [{ label: ctx.say('review.explain.glance.country'), before: ctx.say('review.explain.glance.unknown'), after: ctx.say('review.explain.glance.chosen') }] } };
  }
  const named = countryName(ctx, country);
  const marked = rule === 'domestic' ? invoices.length - withVat : withVat;
  const short = t.paragraph(t.say(`review.explain.country.short.${rule}`, { country: named, marked, count: invoices.length, vat: vat() })) as ExplanationParagraph;
  const glance: GlanceSpec = {
    pairs: [{ label: ctx.say('review.explain.glance.country'), before: ctx.say('review.explain.glance.unknown'), after: named }],
    counts: [
      ...(marked > 0 ? [{ label: ctx.say('review.explain.glance.rebook', { count: marked }), tone: 'warning' as const }] : []),
      ...(rule !== 'domestic' ? [{ label: ctx.say('review.explain.glance.provisional'), tone: 'warning' as const }] : []),
    ],
  };
  return { short, glance };
}

/** The VAT id before and after, where an id is entered. */
function vatIdGlance(f: Facts): GlanceSpec | undefined {
  const { ctx, first, answer } = f;
  if (answer.option !== 'enter' || !answer.value) return undefined;
  const partner = partnerOf(ctx.books, first);
  const old = (partner ? ctx.books.partnerById.get(partner)?.vat_id : '') ?? '';
  return { pairs: [{ label: ctx.say('review.explain.glance.vatId'), before: old.trim() === '' ? ctx.say('review.explain.glance.unknown') : old, after: answer.value }] };
}

// ---- a VAT id -------------------------------------------------------------------------------------------------------------

function vatId(f: Facts): ExplanationParagraph[] {
  const { ctx, t, first, answer, group } = f;
  const partnerId = partnerOf(ctx.books, first);
  const partner = partnerId ? ctx.books.partnerById.get(partnerId) : undefined;
  const name = partner?.name ?? '';
  const { invoices, paragraph } = partnerTouches(f, partnerId);
  const country = partner?.country ?? null;
  const named = countryName(ctx, country);
  const zeroRated = invoices.filter((i) => i.direction === 'receivable' && isZeroRated(i) && i.booked.net.currency === base(ctx));
  const question = group.questions.find((q) => q.decisionId === first.id);
  const due = question?.moneyAtRisk ?? null;
  const rate = standardVatRate(ctx.books, partnerId);
  const old = partner?.vat_id ?? '';
  const problem = partner ? vatIdFlagReason(partner.vat_id, partner.country) : null;

  const zeroLine =
    zeroRated.length > 0
      ? t.say(zeroRated.length === invoices.length ? 'review.explain.vatid.zeroAll' : 'review.explain.vatid.zero', {
          count: zeroRated.length,
          zero: zeroRated.length,
          net: t.money(sumCents(zeroRated.map((i) => toCents(i.booked.net.amount))), base(ctx), 'review.explain.label.net', sumTarget(zeroRated, 'net')),
        })
      : null;
  const idLine =
    old.trim() === ''
      ? t.say('review.explain.id.none')
      : problem?.key === 'vatid.problem.notAnId'
        ? t.say(problem.key, { ...problem.params, countryName: named })
        : problem
          ? `${t.say('review.explain.vatid.have', { value: old })} ${t.say(problem.key, { ...problem.params, countryName: named })}`
          : t.say('review.explain.vatid.have', { value: old });

  const asking = answer.option === 'ask_customer' || answer.option === CONTACT;
  const does = asking
    ? t.say('review.explain.vatid.does.ask', { partner: name })
    : answer.option === 'enter' && answer.value
      ? t.say(old.trim() === '' ? 'review.explain.vatid.does.enterNew' : 'review.explain.vatid.does.enter', { id: answer.value, old, partner: name, country: named })
      : answer.option === 'enter'
        ? t.say('review.explain.vatid.does.enterAny')
        : t.say('review.explain.vatid.does.none', { partner: name });

  const vatBooked = () => t.money(totals(ctx, invoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));
  const means =
    group.kind === 'zeroRatedNoVatId' && zeroRated.length > 0 && due !== null
      ? country === null
        ? t.say('review.explain.vatid.means.zeroNoCountry', { due: t.money(due.cents, due.currency, 'review.explain.label.due') })
        : isEuCountry(country)
          ? t.say('review.explain.vatid.means.zeroEu', { partner: name, country: named, rate: rate ?? '', due: t.money(due.cents, due.currency, 'review.explain.label.due') })
          : t.say('review.explain.vatid.means.zeroOther', { partner: name })
      : invoices.length === 0
        ? t.say('review.explain.vatid.means.none')
        : t.say('review.explain.vatid.means.domestic', { vat: vatBooked() });

  const unknown = asking ? t.say('review.explain.vatid.unknown.ask') : t.say('review.explain.vatid.unknown.enter', { partner: name });
  const zeroOpen = zeroRated.length > 0 && group.kind === 'zeroRatedNoVatId';
  const next = asking
    ? t.say(zeroOpen ? 'review.explain.vatid.next.askZero' : 'review.explain.vatid.next.ask')
    : answer.option === 'enter'
      ? t.say(zeroOpen ? 'review.explain.vatid.next.enterZero' : 'review.explain.vatid.next.enter')
      : t.say('review.explain.vatid.next.none');

  return present([paragraph, t.paragraph(zeroLine, idLine), t.does(does), t.paragraph(means), t.paragraph(unknown, ...unknownLines(f)), t.paragraph(next)]);
}

// ---- a refund no credit note explains, a payment no invoice explains --------------------------------------------

function payment(f: Facts, kind: 'refund' | 'receipt'): ExplanationParagraph[] {
  const { ctx, t, first, answer } = f;
  const { books } = ctx;
  const transaction = referencedTransactions(books, first)[0];
  if (!transaction) return [];
  const pickOption = kind === 'refund' ? 'pick_credit_note' : 'assign_invoice';
  const amount = Math.abs(toCents(transaction.amount.amount));
  const money = (cents = amount) => t.money(cents, transaction.currency, 'review.explain.label.payment', { kind: 'transaction', id: transaction.id }, { id: transaction.id });
  const candidates = candidateRecords(books, first.id, pickOption, Infinity);
  const best = candidates[0] ? books.invoiceById.get(candidates[0].recordId) : undefined;
  const open = (i: Invoice) => t.money(toCents(i.payment.open.amount), i.payment.open.currency, 'review.explain.label.open', { kind: 'invoice', id: i.id }, { id: i.id });
  const family = kind === 'refund' ? 'refund' : 'receipt';
  const picked = answer.option === pickOption && answer.value ? books.invoiceById.get(answer.value) : undefined;

  const touches = t.paragraph(
    t.say(`review.explain.${family}.touches`, { amount: money(), date: day(ctx, transaction.booking_date) }),
    candidates.length === 0
      ? t.say(`review.explain.${family}.fitsNone`)
      : !best || !(candidates[0].exactAmount || candidates[0].samePartner)
        ? t.say(`review.explain.${family}.fitsWeak`, { count: candidates.length })
        : candidates.length === 1
        ? t.say(`review.explain.${family}.fitsOne`, { id: best.id, open: open(best) })
        : t.say(`review.explain.${family}.fits`, { count: candidates.length, id: best.id, open: open(best) }),
  );

  let does: string;
  let means: string;
  let next: string;
  if (answer.option === pickOption) {
    if (picked) {
      const effect = decisionEffect(books, first.id, pickOption, { recordId: picked.id });
      const total = effect.totals[0];
      const covered = total ? total.before.cents - total.after.cents : amount;
      does = total
        ? t.say(`review.explain.${family}.does.pick`, {
            id: picked.id,
            covered: t.money(covered, transaction.currency, 'review.explain.label.covered'),
            before: t.money(total.before.cents, total.before.currency, 'review.explain.label.before', { kind: 'total', id: total.key }),
            after: t.money(total.after.cents, total.after.currency, 'review.explain.label.after', { kind: 'total', id: total.key }),
          })
        : t.say(`review.explain.${family}.does.pickPlain`, { id: picked.id });
      means = t.say(`review.explain.${family}.means.pick`, { id: picked.id, vat: t.money(toCents(picked.booked.vat.amount), picked.booked.vat.currency, 'review.explain.label.vat', { kind: 'invoice', id: picked.id }) });
    } else {
      does = t.say(`review.explain.${family}.does.pickNone`);
      means = t.say(`review.explain.${family}.means.pickNone`);
    }
    next = t.say(`review.explain.${family}.next.pick`);
  } else if (answer.option === null) {
    does = t.say(`review.explain.${family}.does.none`);
    means = t.say(`review.explain.${family}.means.pickNone`);
    next = t.say('review.explain.next.none');
  } else if (kind === 'refund') {
    const option = first.options.find((o) => o.id === answer.option);
    does = t.say('review.explain.refund.does.other', { amount: money(), effect: option?.effect ?? '' });
    means = t.say('review.explain.refund.means.other', { amount: money() });
    next = t.say('review.explain.refund.next.other');
  } else if (answer.option === 'new_customer') {
    does = t.say('review.explain.receipt.does.new', { amount: money() });
    means = t.say('review.explain.receipt.means.new');
    next = t.say('review.explain.receipt.next.new');
  } else {
    does = t.say('review.explain.receipt.does.leave', { amount: money() });
    means = t.say('review.explain.receipt.means.leave', { amount: money() });
    next = t.say('review.explain.receipt.next.leave');
  }
  const unknown = t.paragraph(t.say(`review.explain.${family}.unknown`), engineNote(f), ...unknownLines(f));
  return present([touches, t.does(does), t.paragraph(means), unknown, t.paragraph(next)]);
}

// ---- an overpayment ------------------------------------------------------------------------------------------------------------

function overpayment(f: Facts): ExplanationParagraph[] {
  const { ctx, t, ids, answer } = f;
  const { books } = ctx;
  const rows = ids.flatMap((id) => {
    const decision = decisionOf(ctx, id);
    const transaction = referencedTransactions(books, decision)[0];
    const invoice = referencedInvoices(books, decision)[0];
    const excess = transaction ? transactionExcess(books, transaction.id) : undefined;
    return transaction && invoice && excess ? [{ transaction, invoice, excess }] : [];
  });
  if (rows.length === 0) return [];
  const currency = rows[0].excess.currency;
  const excessSum = sumCents(rows.filter((r) => r.excess.currency === currency).map((r) => r.excess.cents));
  const excess = () => t.money(excessSum, currency, 'review.explain.label.excess', paymentsTarget(rows.map((r) => r.transaction.id)));
  const invoices = rows.map((r) => r.invoice);
  const one = rows.length === 1 ? rows[0] : null;
  const largest = [...rows].sort((a, b) => b.excess.cents - a.excess.cents)[0];

  const touches = one
    ? t.paragraph(
        t.say('review.explain.overpay.touches', {
          partner: one.invoice.partner_name,
          payment: t.money(toCents(one.transaction.amount.amount), one.transaction.currency, 'review.explain.label.payment', { kind: 'transaction', id: one.transaction.id }, { id: one.transaction.id }),
          date: day(ctx, one.transaction.booking_date),
          id: one.invoice.id,
          gross: t.money(toCents(one.invoice.original.gross.amount), one.invoice.original.gross.currency, 'review.explain.label.invoice', { kind: 'invoice', id: one.invoice.id }, { id: one.invoice.id }),
          excess: excess(),
        }),
      )
    : t.paragraph(
        t.say('review.explain.overpay.touchesMany', { count: rows.length, excess: excess() }),
        t.say('review.explain.overpay.largest', {
          id: largest.transaction.id,
          excess: t.money(largest.excess.cents, largest.excess.currency, 'review.explain.label.excess', { kind: 'transaction', id: largest.transaction.id }),
        }),
      );

  const option = answer.option;
  const does = t.say(option === 'keep_as_credit' ? 'review.explain.overpay.does.keep' : option === 'refund' ? 'review.explain.overpay.does.refund' : option === 'write_off' ? 'review.explain.overpay.does.write' : 'review.explain.overpay.does.none', { excess: excess() });
  const vat = () => t.money(totals(ctx, invoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));
  const means = option === 'write_off' ? t.say('review.explain.overpay.means.write', { excess: excess() }) : t.say(one ? 'review.explain.overpay.means.stay.one' : 'review.explain.overpay.means.stay', { vat: vat() });
  const next = option === null ? t.say('review.explain.next.none') : t.say(`review.explain.overpay.next.${option === 'keep_as_credit' ? 'keep' : option === 'refund' ? 'refund' : 'write'}`);
  return present([touches, t.does(does), t.paragraph(means), t.paragraph(t.say('review.explain.overpay.unknown'), ...unknownLines(f)), t.paragraph(next)]);
}

// ---- two records that may be one company -----------------------------------------------------------------------------------

function duplicate(f: Facts): ExplanationParagraph[] {
  const { ctx, t, first, answer } = f;
  const { books } = ctx;
  const ids = referencedPartners(books, first);
  const [a, b] = ids.map((id) => books.partnerById.get(id)!);
  if (!a || !b) return [];
  const invoicesOf = (id: string) => books.invoicesByPartner.get(id) ?? [];
  const sideA = invoicesOf(a.id);
  const sideB = invoicesOf(b.id);
  const sumA = totals(ctx, sideA);
  const sumB = totals(ctx, sideB);
  const side = (id: string, invoices: Invoice[], sum: ReturnType<typeof totals>, key: string) =>
    invoices.length === 0
      ? t.say(`${key}.none`, { id })
      : t.say(key, { id, count: invoices.length, net: t.money(sum.net, base(ctx), 'review.explain.label.net', sumTarget(invoices, 'net')), vat: t.money(sum.vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat')) });
  const norm = (s: string) => s.trim().toLocaleLowerCase();
  const fields: [string, boolean][] = [
    ['name', norm(a.name) === norm(b.name)],
    ['vatId', a.vat_id !== '' && norm(a.vat_id) === norm(b.vat_id)],
    ['iban', a.iban !== '' && norm(a.iban) === norm(b.iban)],
    ['email', a.email !== '' && norm(a.email) === norm(b.email)],
    ['country', a.country !== null && a.country === b.country],
  ];
  const named = (keep: boolean) => list(ctx, fields.filter(([, same]) => same === keep).map(([key]) => t.say(`review.explain.field.${key}`)));
  const shared = fields.some(([, same]) => same);
  const differs = fields.some(([, same]) => !same);

  const merge = answer.option === 'merge';
  const label = merge ? optionLabel(ctx, first.id, 'merge') : '';
  const keep = [a, b].find((p) => label.includes(p.id)) ?? a;
  const retire = keep === a ? b : a;
  const moving = invoicesOf(retire.id).length;
  const does = merge
    ? moving === 0
      ? t.say('review.explain.duplicate.does.mergeEmpty', { retired: retire.id, kept: keep.id })
      : t.say('review.explain.duplicate.does.merge', { retired: retire.id, kept: keep.id, count: moving })
    : answer.option === 'keep_both'
      ? t.say('review.explain.duplicate.does.keep')
      : t.say('review.explain.duplicate.does.none');
  const allInvoices = [...sideA, ...sideB];
  const vat = t.money(totals(ctx, allInvoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(allInvoices, 'vat'));
  const means = t.say(answer.option === 'keep_both' ? 'review.explain.duplicate.means.keep' : 'review.explain.duplicate.means.merge', { vat });
  const sure = first.confidence === undefined ? null : t.say('review.explain.sure', { percent: percent(ctx, first.confidence) });

  return present([
    t.paragraph(
      t.say('review.explain.duplicate.touches', { a: a.id, b: b.id }),
      side(a.id, sideA, sumA, 'review.explain.duplicate.side'),
      side(b.id, sideB, sumB, 'review.explain.duplicate.side'),
      shared && t.say('review.explain.duplicate.shared', { fields: named(true) }),
      differs && t.say('review.explain.duplicate.differs', { fields: named(false) }),
    ),
    t.does(does),
    t.paragraph(means),
    t.paragraph(t.say('review.explain.duplicate.unknown'), sure, engineNote(f)),
    t.paragraph(t.say(merge ? 'review.explain.duplicate.next.merge' : answer.option === null ? 'review.explain.next.none' : 'review.explain.duplicate.next.keep')),
  ]);
}

// ---- an expense account ----------------------------------------------------------------------------------------------------------

function classification(f: Facts): ExplanationParagraph[] {
  const { ctx, t, ids, group, answer } = f;
  const { books } = ctx;
  const rows = ids.flatMap((id) => referencedInvoices(books, decisionOf(ctx, id)).slice(0, 1).map((invoice) => ({ id, invoice })));
  if (rows.length === 0) return [];
  const invoices = rows.map((r) => r.invoice);
  const sum = totals(ctx, invoices);
  const net = () => t.money(sum.net, base(ctx), 'review.explain.label.net', sumTarget(invoices, 'net'));
  const vat = () => t.money(sum.vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));
  const one = invoices.length === 1 ? invoices[0] : null;
  const to = answer.option;
  const toName = to === null ? '' : accountName(ctx, to);

  const description = typeof group.params.description === 'string' ? group.params.description : '';
  const touches = one
    ? t.paragraph(
        t.say('review.explain.account.touches.one', {
          id: one.id,
          partner: one.partner_name,
          date: day(ctx, one.date),
          net: net(),
          vat: vat(),
          from: one.classification.account,
          fromName: accountName(ctx, one.classification.account),
          percent: percent(ctx, one.classification.confidence),
        }),
      )
    : t.paragraph(t.say(description === '' ? 'review.explain.account.touches.manyPlain' : 'review.explain.account.touches.many', { count: invoices.length, description, net: net(), vat: vat(), accounts: new Set(invoices.map((i) => i.classification.account)).size }));

  // What moves: the invoices not on the account already, with the net of each as the effect derives it.
  const movesRows = to === null ? [] : rows.filter((r) => r.invoice.classification.account !== to);
  const moves = movesRows.map((r) => r.invoice);
  const movedNet = to === null ? 0 : sumCents(movesRows.map((r) => decisionEffect(books, r.id, to).amount?.cents ?? 0));
  const movedVat = sumCents(moves.map((i) => toCents(i.booked.vat.amount)));
  const stay = invoices.length - moves.length;
  // The net that moves opens the rows only where it is the booked net of those invoices.
  const movedRows = sumCents(moves.map((i) => toCents(i.booked.net.amount))) === movedNet ? sumTarget(moves, 'net') : undefined;
  const moved = () => t.money(movedNet, base(ctx), 'review.explain.label.moved', movedRows);
  const does =
    to === null
      ? t.say('review.explain.account.does.none')
      : one
        ? moves.length === 0
          ? t.say('review.explain.account.does.keep', { to, toName })
          : t.say('review.explain.account.does.one', { moved: moved(), from: one.classification.account, fromName: accountName(ctx, one.classification.account), to, toName })
        : moves.length === 0
          ? t.say('review.explain.account.does.keepMany', { to, toName })
          : stay === 0
            ? t.say('review.explain.account.does.manyAll', { count: invoices.length, to, toName, moved: moved() })
            : t.say('review.explain.account.does.many', { count: moves.length, to, toName, moved: moved(), stay });

  const sameCount = to === null ? 0 : moves.filter((i) => sameVatTreatment(books, i.classification.account, to)).length;
  const movedVatAmount = () => t.money(movedVat, base(ctx), 'review.explain.label.vat', sumTarget(moves, 'vat'));
  const means =
    to === null
      ? t.say('review.explain.account.means.none', { vat: vat() })
      : moves.length === 0
        ? t.say('review.explain.account.means.stay', { vat: vat() })
        : sameCount === moves.length
          ? t.say('review.explain.account.means.same', { vat: movedVatAmount() })
          : sameCount === 0
            ? t.say('review.explain.account.means.differs', { to, vat: movedVatAmount() })
            : t.say('review.explain.account.means.partly', { unknown: moves.length - sameCount, count: moves.length, vat: movedVatAmount() });

  const next = to === null ? t.say('review.explain.next.none') : t.say('review.explain.account.next', { to, toName });
  return present([touches, t.does(does), t.paragraph(means), t.paragraph(t.say('review.explain.account.unknown'), engineNote(f), ...unknownLines(f)), t.paragraph(next)]);
}

// ---- a rounding difference ------------------------------------------------------------------------------------------------------------

function rounding(f: Facts): ExplanationParagraph[] {
  const { ctx, t, ids, answer } = f;
  const { books } = ctx;
  const rows = ids.flatMap((id) => {
    const invoice = referencedInvoices(books, decisionOf(ctx, id))[0];
    const effect = decisionEffect(books, id, 'use_export_gross');
    return invoice ? [{ invoice, effect }] : [];
  });
  if (rows.length === 0) return [];
  const invoices = rows.map((r) => r.invoice);
  const diff = sumCents(rows.map((r) => r.effect.amount?.cents ?? 0));
  const diffAmount = () => t.money(diff, rows[0].invoice.original.gross.currency, 'review.explain.label.difference', sumTarget(rows.map((r) => r.invoice), 'difference'));
  const one = rows.length === 1 ? rows[0].invoice : null;
  const vat = t.money(totals(ctx, invoices).vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat'));

  const touches = one
    ? t.paragraph(
        t.say('review.explain.rounding.touches.one', {
          id: one.id,
          partner: one.partner_name,
          gross: t.money(toCents(one.original.gross.amount), one.original.gross.currency, 'review.explain.label.invoice', { kind: 'invoice', id: one.id }, { id: one.id }),
          computed: t.money(toCents(one.booked.net.amount) + toCents(one.booked.vat.amount), one.booked.net.currency, 'review.explain.label.computed'),
          diff: diffAmount(),
        }),
      )
    : t.paragraph(
        t.say('review.explain.rounding.touches.many', { count: rows.length, diff: diffAmount() }),
        t.say('review.explain.rounding.example', {
          id: rows[0].invoice.id,
          gross: t.money(toCents(rows[0].invoice.original.gross.amount), rows[0].invoice.original.gross.currency, 'review.explain.label.invoice', { kind: 'invoice', id: rows[0].invoice.id }, { id: rows[0].invoice.id }),
        }),
      );
  const does = t.say(answer.option === 'use_net_plus_vat' ? 'review.explain.rounding.does.net' : answer.option === 'use_export_gross' ? 'review.explain.rounding.does.gross' : 'review.explain.rounding.does.none', { diff: diffAmount() });
  const next = answer.option === 'use_net_plus_vat' ? 'review.explain.rounding.next.net' : answer.option === 'use_export_gross' ? 'review.explain.rounding.next.gross' : 'review.explain.next.none';
  return present([touches, t.does(does), t.paragraph(t.say('review.explain.rounding.means', { vat })), t.paragraph(t.say('review.explain.rounding.unknown'), engineNote(f), ...unknownLines(f)), t.paragraph(t.say(next))]);
}

// ---- "What changes in my books?" -----------------------------------------------------------------------------------------------------

/** The paragraphs of the full explanation of what an answer changes, or null for a kind of question this agent has no template for. */
function changesParagraphs(f: Facts): ExplanationParagraph[] | null {
  switch (f.first.type) {
    case 'missing_country':
      return missingCountry(f);
    case 'malformed_vat_id':
      return vatId(f);
    case 'unexplained_refund':
      return payment(f, 'refund');
    case 'unmatched_receipt':
      return payment(f, 'receipt');
    case 'overpayment':
      return overpayment(f);
    case 'possible_duplicate_partner':
      return duplicate(f);
    case 'uncertain_classification':
      return classification(f);
    case 'rounding_difference':
      return rounding(f);
    default:
      return null;
  }
}

/** "What changes in my books?": a short answer, what moves as a visual, and the five parts one level down (decisions #128, #133). */
export function explainChanges(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>, answer: Answer): Explained | null {
  const group = groupOf(ctx, unit.groupId);
  const first = decisionOf(ctx, unit.decisionIds[0]);
  const f: Facts = { ctx, t: new Tell(ctx), ids: unit.decisionIds, group, first, answer };
  const all = changesParagraphs(f);
  if (all === null || all.length === 0) return null;
  const moreLabel = ctx.say('review.explain.more');
  if (first.type === 'missing_country') {
    const custom = missingCountryShort(f);
    if (custom) return { short: [custom.short], glance: custom.glance, more: styled(all), moreLabel };
  }
  const does = f.t.doesPara;
  const at = does ? all.indexOf(does) : -1;
  if (does === null || at < 0) return { short: [all[0]], more: styled(all.slice(1)), moreLabel };
  const [lead, rest] = firstSentence(does);
  const glance = first.type === 'malformed_vat_id' ? vatIdGlance(f) : undefined;
  return { short: [lead], ...(glance ? { glance } : {}), more: styled(all.map((p, i) => (i === at ? rest : p)).filter((p): p is ExplanationParagraph => p !== null)), moreLabel };
}

/** The name of an answer in the explanation's own words: the country typed, the account, or the engine's label. */
export function answerName(ctx: AgentContext, decisionId: string, answer: Answer): string {
  if (answer.option === null) return '';
  const type = decisionOf(ctx, decisionId).type;
  if (type === 'missing_country') {
    const code = answer.option === 'other' ? answer.value : answer.option;
    return code ? countryName(ctx, code) : optionLabel(ctx, decisionId, answer.option);
  }
  if (type === 'uncertain_classification') return `${answer.option} ${accountName(ctx, answer.option)}`;
  return optionLabel(ctx, decisionId, answer.option);
}

// ---- "Why is this first?" ------------------------------------------------------------------------------------------------------------------

export function explainWhyFirst(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>): Explained {
  const t = new Tell(ctx);
  const group = groupOf(ctx, unit.groupId);
  const question = group.questions.find((q) => q.decisionId === unit.decisionIds[0])!;
  const u = ctx.rules.urgency;
  const points = (value: number) => whole(ctx, value);
  const records = referencedRecords(ctx, unit.decisionIds[0]);

  const kind = t.say('review.explain.first.kind', { points: points(question.factors.consequence), max: u.maxPoints.consequence, reason: ctx.say(consequenceReasonKey(question.kind)) });
  const money =
    question.moneyAtRisk && question.moneyAtRisk.cents > 0
      ? t.say('review.explain.first.money', { points: points(question.factors.moneyAtRisk), max: u.maxPoints.moneyAtRisk, amount: t.money(question.moneyAtRisk.cents, question.moneyAtRisk.currency, 'review.briefing.atRisk', records.length === 1 ? records[0] : undefined) })
      : t.say('review.explain.first.noMoney', { max: u.maxPoints.moneyAtRisk, reason: question.moneyReasonKey ? ctx.say(question.moneyReasonKey) : '' });

  const blocks = question.blocks.length;
  const unblocks =
    blocks === 0
      ? t.say('review.explain.first.noUnblocks', { max: u.maxPoints.unblocks })
      : t.say(blocks === 1 ? 'review.explain.first.unblocksOne' : 'review.explain.first.unblocks', { count: blocks, points: points(question.factors.unblocks), max: u.maxPoints.unblocks });

  const effort = (u.effortMinutes[group.decisionType] ?? u.defaultEffortMinutes) / (group.canApplyToAll ? group.count : 1);
  const quick = question.quick
    ? t.say('review.explain.first.quickMany', { count: group.count, time: minutesIn(t, ctx, effort), points: points(question.factors.quick), max: u.maxPoints.quick })
    : t.say('review.explain.first.quick', { time: minutesIn(t, ctx, effort), points: points(question.factors.quick), max: u.maxPoints.quick });

  // What waits for it, by group, and what it waits for itself.
  const waiting = new Map<string, number>();
  for (const id of question.blocks) {
    const owner = ctx.groups.find((g) => g.decisionIds.includes(id));
    if (owner) waiting.set(owner.id, (waiting.get(owner.id) ?? 0) + 1);
  }
  const waits = waitsFor(ctx, { groupId: unit.groupId, decisionIds: [unit.decisionIds[0]] });
  // The model first, then this question (decision 132). Every number comes from the profile's rules.
  const model = t.paragraph(t.say('review.explain.first.model', { consequence: u.maxPoints.consequence, money: u.maxPoints.moneyAtRisk, unblocks: u.maxPoints.unblocks, quick: u.maxPoints.quick }));
  const labels = t.paragraph(t.say('review.explain.first.labels', { doNow: u.labels.doNow, next: u.labels.next }));
  // The short answer: the score and what most of it comes from. The visual shows the four parts.
  const ranked = (['consequence', 'moneyAtRisk', 'unblocks', 'quick'] as const).map((key) => ({ key, value: question.factors[key] })).filter((x) => x.value > 0).sort((x, y) => y.value - x.value).slice(0, 2);
  const driver = (key: 'consequence' | 'moneyAtRisk' | 'unblocks' | 'quick'): string =>
    key === 'moneyAtRisk' && question.moneyAtRisk
      ? t.say('review.explain.first.driver.moneyAtRisk', { amount: t.money(question.moneyAtRisk.cents, question.moneyAtRisk.currency, 'review.briefing.atRisk', records.length === 1 ? records[0] : undefined) })
      : t.say(`review.explain.first.driver.${key}`);
  const short = t.paragraph(
    unit.decisionIds.length > 1 ? t.say('review.explain.first.shortMany', { score: question.score, label: ctx.say(`urgency.label.${question.label}`), count: unit.decisionIds.length }) : t.say('review.explain.first.short', { score: question.score, label: ctx.say(`urgency.label.${question.label}`) }),
    ranked.length > 0 && t.say('review.explain.first.shortDrivers', { drivers: list(ctx, ranked.map((x) => driver(x.key))) }),
  ) as ExplanationParagraph;
  const bar = (key: 'consequence' | 'moneyAtRisk' | 'unblocks' | 'quick', max: number) => ({ label: ctx.say(`review.explain.first.bar.${key}`), text: ctx.say('review.explain.first.bar.points', { points: points(question.factors[key]), max }), value: question.factors[key], max });
  const unlockLinks = [...waiting].map(([id, count]) => ({ label: titleOf(ctx, id), count, onPress: act('goTo', { groupId: id }) }));
  const total = unlockLinks.reduce((sum, l) => sum + l.count, 0);
  const glance: GlanceSpec = {
    badge: { label: ctx.say(`urgency.label.${question.label}`), tone: LABEL_COLOR[question.label] as 'error' | 'warning' | 'gray' },
    bars: [bar('consequence', u.maxPoints.consequence), bar('moneyAtRisk', u.maxPoints.moneyAtRisk), bar('unblocks', u.maxPoints.unblocks), bar('quick', u.maxPoints.quick)],
    ...(total > 0 ? { links: { label: ctx.say('review.explain.first.glance.unlocks', { count: total }), links: unlockLinks.map((l) => ({ label: l.label, onPress: l.onPress })) } } : {}),
  };
  // The full explanation, one level down: the model and the labels (decision 132), then this question's parts.
  const more = present([model, labels, t.paragraph(kind, money), t.paragraph(unblocks, quick), t.paragraph(waits.length > 0 && t.say('review.explain.first.waits', { list: list(ctx, waits.map((g) => titleOf(ctx, g.id))) }))]);
  return { short: [short], glance, more: styled(more), moreLabel: ctx.say('review.explain.first.more') };
}

/** The one record a question points at, where it has exactly one: the invoice or the payment. */
function referencedRecords(ctx: AgentContext, decisionId: string): { kind: string; id: string }[] {
  const decision = decisionOf(ctx, decisionId);
  const invoices = referencedInvoices(ctx.books, decision).map((i) => ({ kind: 'invoice', id: i.id }));
  const transactions = referencedTransactions(ctx.books, decision).map((t) => ({ kind: 'transaction', id: t.id }));
  return [...invoices, ...transactions];
}

// ---- "Why this answer?" ---------------------------------------------------------------------------------------------------------------------

function whyAnswerParagraphs(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>, suggestion: Suggestion): ExplanationParagraph[] {
  const t = new Tell(ctx);
  const { books } = ctx;
  const first = decisionOf(ctx, unit.decisionIds[0]);
  const partnerId = partnerOf(books, first);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const answer = { option: suggestion.option, ...(suggestion.value !== undefined ? { value: suggestion.value } : {}) };
  const name = answerName(ctx, first.id, answer);
  const others = first.options.filter((o) => o.id !== suggestion.option);
  const open = (i: Invoice) => t.money(toCents(i.payment.open.amount), i.payment.open.currency, 'review.explain.label.open', { kind: 'invoice', id: i.id }, { id: i.id });
  const paragraphs: (ExplanationParagraph | null)[] = [];

  switch (suggestion.kind) {
    case 'vatPrefix': {
      const code = suggestion.option === 'other' ? String(suggestion.value ?? '') : suggestion.option;
      paragraphs.push(
        t.paragraph(t.say('review.explain.answer.vatPrefix.rests', { partner: partner?.name ?? '', prefix: partner ? (vatIdPrefix(partner.vat_id) ?? '') : '', country: countryName(ctx, code) })),
        t.paragraph(t.say('review.explain.answer.vatPrefix.other', { country: countryName(ctx, code) })),
        t.paragraph(t.say('review.explain.answer.vatPrefix.sure', { country: countryName(ctx, code) })),
      );
      break;
    }
    case 'domesticInvoices': {
      const invoices = (partnerId ? (books.invoicesByPartner.get(partnerId) ?? []) : []).filter((i) => i.direction === 'receivable');
      const sum = totals(ctx, invoices);
      const code = suggestion.option === 'other' ? String(suggestion.value ?? '') : suggestion.option;
      paragraphs.push(
        t.paragraph(
          t.say('review.explain.answer.domestic.rests', { partner: partner?.name ?? '', count: invoices.length, country: countryName(ctx, code), vat: t.money(sum.vat, base(ctx), 'review.explain.label.vat', sumTarget(invoices, 'vat')) }),
        ),
        t.paragraph(t.say('review.explain.answer.domestic.other')),
        t.paragraph(t.say('review.explain.answer.domestic.sure', { country: countryName(ctx, code) })),
      );
      break;
    }
    case 'duplicatePartner': {
      const other = books.partnerById.get(String(suggestion.params.otherId));
      paragraphs.push(
        t.paragraph(t.say('review.explain.answer.duplicate.rests', { otherId: String(suggestion.params.otherId), vatId: String(suggestion.params.vatId), country: countryName(ctx, partner?.country ?? null) }), other && t.say('review.explain.answer.duplicate.source', { id: other.id, row: other.source.row, file: other.source.file })),
        t.paragraph(t.say('review.explain.answer.duplicate.other')),
        t.paragraph(t.say('review.explain.answer.duplicate.sure')),
      );
      break;
    }
    case 'bestMatch': {
      const option = suggestion.option;
      const candidates = candidateRecords(books, first.id, option, 4);
      const transaction = referencedTransactions(books, first)[0];
      const best = candidates[0];
      const bestInvoice = best ? books.invoiceById.get(best.recordId) : undefined;
      const paid = transaction ? Math.abs(toCents(transaction.amount.amount)) : 0;
      const gap = (i: Invoice) => Math.abs(toCents(i.payment.open.amount) - paid);
      const gapAmount = (i: Invoice) => t.money(gap(i), i.payment.open.currency, 'review.explain.label.gap');
      paragraphs.push(
        t.paragraph(
          transaction && bestInvoice && t.say('review.explain.answer.match.rests', { payment: t.money(paid, transaction.currency, 'review.explain.label.payment', { kind: 'transaction', id: transaction.id }, { id: transaction.id }), id: bestInvoice.id, open: open(bestInvoice) }),
        ),
        t.paragraph(
          ...(candidates.length > 1
            ? candidates.slice(1).flatMap((c) => {
                const invoice = books.invoiceById.get(c.recordId);
                return invoice ? [t.say(`review.explain.answer.match.alt.${c.fit}`, { id: invoice.id, open: open(invoice), gap: gapAmount(invoice) })] : [];
              })
            : [t.say('review.explain.answer.match.noAlt')]),
        ),
        t.paragraph(
          best && bestInvoice
            ? t.say(best.exactAmount ? 'review.explain.answer.match.sure.exact' : best.samePartner ? 'review.explain.answer.match.sure.partner' : 'review.explain.answer.match.sure.amount', { gap: gapAmount(bestInvoice) })
            : null,
        ),
      );
      break;
    }
    default: {
      // The engine's own suggestion: an account for expenses, or one of the options of the question.
      const account = books.accountById.get(suggestion.option);
      const spread = new Map<string, number>();
      for (const id of unit.decisionIds) {
        const chosen = decisionOf(ctx, id).suggested_option;
        if (chosen) spread.set(chosen, (spread.get(chosen) ?? 0) + 1);
      }
      const invoice = referencedInvoices(books, first)[0];
      const list_ = (items: string[]) => list(ctx, items);
      paragraphs.push(
        t.paragraph(
          t.say(unit.decisionIds.length === 1 ? 'review.explain.answer.engine.restsOne' : suggestion.count === unit.decisionIds.length ? 'review.explain.answer.engine.restsAll' : 'review.explain.answer.engine.rests', { answer: name, count: suggestion.count, all: unit.decisionIds.length }),
          account && invoice && t.say('review.explain.answer.engine.account', { id: invoice.id, net: t.money(toCents(invoice.booked.net.amount), invoice.booked.net.currency, 'review.explain.label.net', { kind: 'invoice', id: invoice.id }) }),
          first.why_suggested && t.say('review.explain.engineNote', { why: first.why_suggested }),
        ),
        t.paragraph(
          others.length > 0
            ? t.say(account ? 'review.explain.answer.engine.altAccounts' : 'review.explain.answer.engine.altOptions', { list: list_(others.map((o) => (account ? o.label : `${o.label} (${o.effect})`))) })
            : t.say('review.explain.answer.engine.noAlt'),
          account && invoice && invoice.classification.account !== suggestion.option && t.say('review.explain.answer.engine.current', { from: invoice.classification.account, fromName: accountName(ctx, invoice.classification.account), percent: percent(ctx, invoice.classification.confidence) }),
        ),
        t.paragraph(
          first.type === 'uncertain_classification' && invoice
            ? t.say('review.explain.answer.engine.sureAccount', { percent: percent(ctx, invoice.classification.confidence), threshold: percent(ctx, REVIEW_BELOW) })
            : first.confidence !== undefined
              ? t.say('review.explain.sure', { percent: percent(ctx, first.confidence) })
              : t.say('review.explain.answer.engine.noConfidence'),
        ),
      );
      break;
    }
  }
  return present(paragraphs);
}

/** "Why this answer?" when there is no suggestion: what was looked at, and why it didn't lead to one. */
function noSuggestionParagraphs(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>): ExplanationParagraph[] {
  const t = new Tell(ctx);
  const { books } = ctx;
  const first = decisionOf(ctx, unit.decisionIds[0]);
  const partnerId = partnerOf(books, first);
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  const name = partner?.name ?? '';
  const transaction = referencedTransactions(books, first)[0];
  const engine = first.suggested_option
    ? t.say(first.why_suggested ? 'review.explain.answer.none.engine' : 'review.explain.answer.none.engineBare', { answer: optionLabel(ctx, first.id, first.suggested_option), why: first.why_suggested ?? '' })
    : t.say('review.explain.answer.none.noEngine');

  const looked: (string | null)[] = [];
  if (first.type === 'malformed_vat_id') looked.push(t.say('review.explain.answer.none.vatid', { partner: name }));
  else if (first.type === 'missing_country') looked.push(t.say('review.explain.answer.none.country', { partner: name }));
  else if ((first.type === 'unexplained_refund' || first.type === 'unmatched_receipt') && transaction) {
    const option = first.type === 'unexplained_refund' ? 'pick_credit_note' : 'assign_invoice';
    const candidates = candidateRecords(books, first.id, option, Infinity);
    const paid = Math.abs(toCents(transaction.amount.amount));
    looked.push(
      t.say(first.type === 'unexplained_refund' ? 'review.explain.answer.none.refund' : 'review.explain.answer.none.receipt', {
        payment: t.money(paid, transaction.currency, 'review.explain.label.payment', { kind: 'transaction', id: transaction.id }, { id: transaction.id }),
        count: candidates.length,
      }),
    );
  }
  return present([t.paragraph(t.say('review.explain.answer.none.lead'), ...looked), t.paragraph(engine), t.paragraph(t.say('review.explain.answer.none.sure'))]);
}

/** Splits paragraphs into the short answer (the first sentence) and the rest, one level down. */
function shortened(ctx: AgentContext, all: ExplanationParagraph[], glance?: GlanceSpec): Explained | null {
  if (all.length === 0) return null;
  const [lead, rest] = firstSentence(all[0]);
  const more = [rest, ...all.slice(1)].filter((p): p is ExplanationParagraph => p !== null);
  return { short: [lead], ...(glance ? { glance } : {}), more: styled(more), moreLabel: ctx.say('review.explain.answer.more') };
}

/** "Why this answer?": the answer in a sentence, its source as one muted line, the alternatives and the confidence in the fold. */
export function explainWhyAnswer(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>, suggestion: Suggestion): Explained | null {
  const source = ctx.say(suggestion.source.key, suggestion.source.params as Record<string, string | number>);
  return shortened(ctx, whyAnswerParagraphs(ctx, unit, suggestion), { source: { text: source } });
}

export function explainNoSuggestion(ctx: AgentContext, unit: Pick<Unit, 'groupId' | 'decisionIds'>): Explained | null {
  return shortened(ctx, noSuggestionParagraphs(ctx, unit));
}
