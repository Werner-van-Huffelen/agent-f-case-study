// What the chat overlay answers to a sentence (F18): how it understood you, what it could not place, what
// matches. Pure: the hook in `useViewChat.ts` applies it to the screen. A reply is plain data so the
// conversation can keep it.
import type { View } from '../../app';
import type { Permissions, Translator } from '../../profile';
import type { SelectionTarget } from '../../app/Navigation';
import type { Books } from '../../domain';
import { applyFilter, countAndTotal, describeFilter, filterFromJson, filterToJson, stripForRole, viewRows } from '../../domain/views';
import type { Ambiguity, ChipText, ParsedView, ViewFilter, ViewTarget } from '../../domain/views';
import { amountOutOfRange, safeCents } from './cents';
import { selectionRows } from '../lineage/rows';
import { planScreen } from './plan';
import { VIEW_OF_TARGET } from './targets';

/** One thing the person has to choose before the view can be set: the words, and the partners they fit. */
export interface ViewQuestion {
  word: string;
  candidates: { id: string; name: string }[];
}

export interface ViewTotal {
  /** The string key of the figure's name, as the screen under its table writes it. */
  labelKey: string;
  currency: string;
  cents: number;
  /** The rows behind it: always, except for a role that sees totals only. */
  lineage: SelectionTarget | null;
  /** Depends on a question that is still open: the screen's footer marks the same figure provisional. */
  provisional: boolean;
}

export interface ViewReply {
  id: number;
  sentence: string;
  /** `nothing`: no part of the sentence could be placed. */
  kind: 'view' | 'nothing';
  target: ViewTarget;
  /** The screen the view belongs on. */
  view: View;
  /** The screen's filter was set from this reply. */
  applied: boolean;
  /** The person's role may open that screen. */
  canOpen: boolean;
  /** The role gets totals only (the managing director): no rows, no screen to go to. */
  totalsOnly: boolean;
  /** The screen has no filter object (the review), so nothing can be set there. */
  unfiltered: boolean;
  chips: ChipText[];
  /** The chips of parts the screen has no control for. */
  skipped: string[];
  unknown: string[];
  /** The first name that fits several partners; nothing is set until it is answered. */
  question: ViewQuestion | null;
  /** The names after it, asked one after the other. */
  later: Ambiguity[];
  /** The filter so far, as `filterToJson` writes it. */
  filter: string;
  count: number;
  totals: ViewTotal[];
  /** Rows in another currency: counted, but left out of the totals, as the footer under the table says. */
  otherCurrency: number;
  /** The string key of why there is no total, when the count stands alone (the review questions: their money at risk has no rows to open). */
  noTotalKey: string | null;
  /** Rows with no amount to add (a question that affects no figure). They are counted, never given a value. */
  withoutAmount: number;
  /** Set when nothing matches: the chip to loosen first, because without it something would. */
  loosen: string | null;
  /** The sentence as the sidebar shows it. */
  label: string;
}

export interface ReplyEnv {
  books: Books;
  permissions: Permissions;
  t: Translator['t'];
  /** For numbers: the profile's `locale`, for example `de-DE`. */
  locale: string;
  /** For the words in dates: the interface language in the same region, for example `en-DE`. */
  wordsLocale: string;
  /** The questions answered or asked of the customer in this walkthrough: the "open" filter leaves them out. */
  settled?: ReadonlySet<string>;
  /** How many questions are still open; the footers mark the sales receivables provisional while there are any. Everything counts as open when left out. */
  openQuestions?: number;
}

/** What the parser found, as far as the reply needs it. */
export interface Reading {
  target: ViewTarget;
  filter: ViewFilter;
  unknown: string[];
  ambiguous: Ambiguity[];
}

export const readingOf = (parsed: ParsedView): Reading => ({ target: parsed.target, filter: parsed.filter, unknown: parsed.unknown, ambiguous: parsed.ambiguous });

/** Whether a sentence was a view at all: it named something to show, or placed at least one part of it. */
export const isView = (parsed: ParsedView): boolean => parsed.targetSource === 'sentence' || parsed.ambiguous.length > 0 || parsed.understood.some((chip) => chip.kind !== 'target');

/** The same filter with one partner added: the answer to a question. */
export function withPartner(filter: ViewFilter, partnerId: string): ViewFilter {
  const copy = filterFromJson(filterToJson(filter));
  if ('partnerIds' in copy && !copy.partnerIds.includes(partnerId)) copy.partnerIds = [...copy.partnerIds, partnerId];
  return copy;
}

/** The parts of a filter that can be left out, as a copy of the filter without them, in the order they are tried when nothing matches. */
function looser(filter: ViewFilter): { kind: ChipText['kind']; filter: ViewFilter }[] {
  const without = (change: (copy: Record<string, unknown>) => void): ViewFilter => {
    const copy = JSON.parse(filterToJson(filter)) as Record<string, unknown>;
    change(copy);
    return filterFromJson(JSON.stringify(copy));
  };
  const out: { kind: ChipText['kind']; filter: ViewFilter }[] = [];
  const has = (key: string) => key in filter;
  const set = (key: string, value: unknown) => (copy: Record<string, unknown>) => {
    copy[key] = value;
  };
  if (has('amount') && (filter as { amount: unknown }).amount !== null) out.push({ kind: 'amount', filter: without(set('amount', null)) });
  if (has('dates') && (filter as { dates: unknown }).dates !== null) out.push({ kind: 'dates', filter: without(set('dates', null)) });
  if (has('status') && (filter as { status: unknown[] }).status.length > 0) out.push({ kind: 'status', filter: without(set('status', [])) });
  if (has('kinds') && (filter as { kinds: unknown[] }).kinds.length > 0) out.push({ kind: 'kind', filter: without(set('kinds', [])) });
  if (has('partnerIds') && (filter as { partnerIds: unknown[] }).partnerIds.length > 0) out.push({ kind: 'partner', filter: without(set('partnerIds', [])) });
  if (has('accounts') && (filter as { accounts: unknown[] }).accounts.length > 0) out.push({ kind: 'account', filter: without(set('accounts', [])) });
  if (has('decidedBy') && (filter as { decidedBy: unknown[] }).decidedBy.length > 0) out.push({ kind: 'decidedBy', filter: without(set('decidedBy', [])) });
  if (has('questionTypes') && (filter as { questionTypes: unknown[] }).questionTypes.length > 0) out.push({ kind: 'questionType', filter: without(set('questionTypes', [])) });
  if (filter.text !== null) out.push({ kind: 'text', filter: without(set('text', null)) });
  return out;
}

/** A partner as a role may see them: the same masking the screens use (an e-mail address or IBAN inside a name goes). */
function partnerName(env: ReplyEnv, id: string): string {
  const partner = env.books.partnerById.get(id);
  if (!partner) return id;
  return stripForRole(partner.type === 'customer' ? 'customers' : 'suppliers', [partner], env.permissions)[0].name;
}

/** How a filter reads as chips: partners by name as the role may see it, accounts by number and name. */
export function chipsOf(env: ReplyEnv, filter: ViewFilter): ChipText[] {
  const accountLabel = (account: string) => {
    const name = env.books.accountById.get(account)?.name;
    return name ? `${account} ${name}` : account;
  };
  return describeFilter(filter, env.t, { locale: env.locale, dateLocale: env.wordsLocale, partnerLabel: (partner) => partnerName(env, partner), accountLabel });
}

interface Measured {
  count: number;
  totals: ViewTotal[];
  withoutAmount: number;
  otherCurrency: number;
  noTotalKey: string | null;
}

/**
 * What the view holds: the screen's own count and totals, worked out with the screen's own filter and the
 * screen's own measure (booked amounts in the base currency, what is open, debit and credit), so the reply
 * and the footer under the table can never disagree. The review has no screen: it is counted by the parser's filter.
 */
function measure(env: ReplyEnv, filter: ViewFilter): Measured {
  const { books, permissions } = env;
  const plan = planScreen(filter, books.baseCurrency);
  if (filter.target === 'questions') {
    // The review has no screen to count with. It is the parser's filter, with answered questions left out when the sentence says "open".
    // The money at risk is worked out per question and has no rows to open behind a total, so the count stands alone.
    const rows = stripForRole(filter.target, viewRows(books, filter.target) as never, permissions) as never[];
    const kept = applyFilter(rows as never, filter as never) as unknown as { decision: { id: string } }[];
    const open = filter.status.includes('open') ? kept.filter((row) => !env.settled?.has(row.decision.id)) : kept;
    return { count: open.length, totals: [], withoutAmount: 0, otherCurrency: 0, noTotalKey: 'views.reply.questions.noTotal' };
  }
  if (plan.selections.length === 0) {
    const rows = stripForRole(filter.target, viewRows(books, filter.target) as never, permissions) as never[];
    const result = countAndTotal(rows as never, filter as never);
    return {
      count: result.count,
      withoutAmount: result.withoutAmount,
      otherCurrency: 0,
      noTotalKey: null,
      totals: Object.entries(result.totals).map(([currency, cents]) => ({ labelKey: 'views.reply.total', currency, cents: safeCents(cents), lineage: null, provisional: false })),
    };
  }
  const context = { groupOfPartner: new Map<string, string>(), seeBankDetails: permissions.canSeeBankDetails, locale: env.locale };
  let count = 0;
  let otherCurrency = 0;
  const totals: ViewTotal[] = [];
  const pending = (env.openQuestions ?? books.decisions.length) > 0;
  const invoices = filter.target === 'invoices';
  plan.selections.forEach((selection, index) => {
    const found = selectionRows(books, selection.target, context);
    // Invoices have one figure per kind, and the rows of the kinds add up to the list; the other screens count their one list.
    if (invoices) count += found.rows.length;
    else if (index === 0) count = found.rows.length;
    // The footer shows a figure for each kind that has rows; the other screens always show theirs.
    otherCurrency += found.rows.filter((row) => !row.inTotal).length;
    // The footers mark what customers owe as provisional while a question is open, and nothing else.
    const provisional = pending && (selection.labelKey === 'books.invoices.total.sales' || selection.target.screen === 'customers');
    if (!invoices || found.rows.length > 0) totals.push({ labelKey: selection.labelKey, currency: found.total.currency, cents: found.total.cents, lineage: selection.target, provisional });
  });
  return { count, totals: count === 0 ? [] : totals, withoutAmount: 0, otherCurrency: count === 0 ? 0 : otherCurrency, noTotalKey: null };
}

export function buildReply(env: ReplyEnv, id: number, sentence: string, reading: Reading): ViewReply {
  const { books, permissions } = env;
  const { target, filter } = reading;
  // An amount too large to hold as cents can't be filtered on: the sentence is answered as not understood, never thrown at.
  if (amountOutOfRange(filter)) return nothingReply(id, sentence, [], target);
  const view = VIEW_OF_TARGET[target];
  const totalsOnly = permissions.view === 'overview';
  const chips = chipsOf(env, filter);

  const plan = planScreen(filter, books.baseCurrency);
  const result = measure(env, filter);
  const totals: ViewTotal[] = result.totals.map((total) => ({ ...total, lineage: totalsOnly ? null : total.lineage }));

  let loosen: string | null = null;
  if (result.count === 0) {
    const pick = looser(filter).find((option) => measure(env, option.filter).count > 0);
    loosen = chips.find((chip) => chip.kind === pick?.kind)?.text ?? null;
  }

  const [first, ...later] = reading.ambiguous;
  const skippedKinds = new Set(plan.skipped);
  return {
    id,
    sentence,
    kind: 'view',
    target,
    view,
    applied: false,
    canOpen: !totalsOnly,
    totalsOnly,
    unfiltered: plan.apply === null,
    chips,
    skipped: chips.filter((chip) => skippedKinds.has(chip.kind)).map((chip) => chip.text),
    unknown: reading.unknown,
    question: first ? { word: first.word, candidates: first.candidates.map((candidate) => ({ id: candidate, name: partnerName(env, candidate) })) } : null,
    later,
    filter: filterToJson(filter),
    count: result.count,
    totals,
    withoutAmount: result.withoutAmount,
    otherCurrency: result.otherCurrency,
    noTotalKey: result.count > 0 ? result.noTotalKey : null,
    loosen,
    label: sentence.trim(),
  };
}

/** The reply to a sentence nothing could be made of. */
export function nothingReply(id: number, sentence: string, unknown: string[], target: ViewTarget): ViewReply {
  return {
    id,
    sentence,
    kind: 'nothing',
    target,
    view: VIEW_OF_TARGET[target],
    applied: false,
    canOpen: false,
    totalsOnly: false,
    unfiltered: false,
    chips: [],
    skipped: [],
    unknown: unknown.length > 0 ? unknown : [sentence.trim()],
    question: null,
    later: [],
    filter: '',
    count: 0,
    totals: [],
    withoutAmount: 0,
    otherCurrency: 0,
    noTotalKey: null,
    loosen: null,
    label: sentence.trim(),
  };
}
