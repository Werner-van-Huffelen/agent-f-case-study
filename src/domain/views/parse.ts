// parseView: a sentence in, a typed filter out. Deterministic and local: no model, no network, no
// records. It never guesses: what it cannot place goes to `unknown`, a name that fits several partners
// goes to `ambiguous`, and only real stop words are ignored.
import type { DecidedBy, DecisionType, Partner } from '../../data/types';
import { readAmounts, looksLikeAmountContext } from './amounts';
import { findDateAtoms, isDateWord, readDateRanges } from './dates';
import {
  ACCOUNT_WORDS,
  COMMAND_WORDS,
  DECIDED_BY_DETERMINERS,
  DECIDED_BY_PHRASES,
  DECIDED_BY_VALUES,
  FREE_TEXT_TRIGGERS,
  JOIN_WORDS,
  LEGAL_FORMS,
  STOP_WORDS,
  buildPhrases,
  type Effect,
} from './lexicon';
import { findPartners, indexPartners, matchName, restrictIndex, type PartnerSpan } from './partners';
import { norm, sourceOf, tokenize, unquote, type Token } from './text';
import type {
  Ambiguity,
  AmountRange,
  BankStatus,
  Chip,
  ChipKind,
  DateRange,
  InvoiceKind,
  InvoiceStatus,
  ParsedView,
  QuestionStatus,
  ViewContext,
  ViewFilter,
  ViewTarget,
} from './types';
import { BANK_STATUSES, INVOICE_STATUSES } from './types';

interface Piece<V = undefined> {
  field: ChipKind;
  first: number;
  last: number;
  value: V;
}

type AnyStatus = InvoiceStatus | BankStatus | QuestionStatus;

const STRONG_TARGETS: readonly ViewTarget[] = ['invoices', 'bank_transactions', 'accounts', 'vat', 'questions'];

/** Which parts each target can be filtered by; anything else the sentence says is reported as unknown. */
const SUPPORTS: Record<ViewTarget, readonly ChipKind[]> = {
  invoices: ['kind', 'partner', 'amount', 'dates', 'status', 'account', 'decidedBy', 'text'],
  bank_transactions: ['partner', 'amount', 'dates', 'status', 'decidedBy', 'text'],
  accounts: ['account', 'amount', 'text'],
  customers: ['partner', 'text'],
  suppliers: ['partner', 'text'],
  vat: ['kind', 'partner', 'amount', 'dates', 'text'],
  questions: ['partner', 'amount', 'questionType', 'status', 'text'],
};

const STATUSES_OF: Record<ViewTarget, readonly AnyStatus[]> = {
  invoices: INVOICE_STATUSES,
  bank_transactions: BANK_STATUSES,
  accounts: [],
  customers: [],
  suppliers: [],
  vat: [],
  questions: ['open'],
};

/** Words that start something the parser reads. A partner's name never starts on one. */
const RESERVED = new Set(
  [
    'over', 'under', 'above', 'below', 'between', 'since', 'until', 'before', 'after', 'than', 'least', 'most', 'less', 'more', 'through', 'thru', 'till',
    'mehr', 'weniger', 'unter', 'ueber', 'uber', 'bis', 'ab', 'seit', 'zwischen', 'nach', 'vor', 'maximum', 'minimum', 'mindestens', 'hoechstens',
    'decided', 'classified', 'booked', 'matched', 'entschieden', 'klassifiziert', 'gebucht',
    'containing', 'contains', 'mentioning', 'mentions', 'regarding', 'enthalt', 'enthaelt', 'enthalten', 'betreffend',
    'last', 'this', 'current', 'previous', 'letzte', 'letztes', 'letzten', 'dieses', 'diesen', 'today', 'heute', 'yesterday', 'gestern',
    ...ACCOUNT_WORDS,
  ].map(norm),
);

const unique2 = <T,>(values: T[]) => [...new Set(values)];

export function parseView(sentence: string, context: ViewContext): ParsedView {
  const tokens = tokenize(sentence);
  const phrases = buildPhrases(context.profileWords);
  const phraseHeads = new Set(phrases.map((p) => p.words[0]));
  const accountIndex = indexPartners(context.accounts.map((a) => ({ id: a.account, name: a.name, type: 'customer' as const })));
  const partnerIndex = indexPartners(context.partners);

  const unknownSpans: { first: number; last: number }[] = [];
  const ambiguous: Ambiguity[] = [];
  const mark = (first: number, last: number) => {
    for (let k = first; k <= last; k++) tokens[k].used = true;
  };
  const isFree = (i: number) => i >= 0 && i < tokens.length && !tokens[i].used;
  const wordAt = (i: number) => (isFree(i) && tokens[i].kind === 'word' ? tokens[i].norm : '');

  // ---- quoted text --------------------------------------------------------------------------
  let text = null as Piece<string> | null;
  tokens.forEach((t, i) => {
    if (t.kind === 'quote' && text === null) {
      // "containing "rent"": the trigger word before the quote belongs to it.
      const trigger = FREE_TEXT_TRIGGERS.find((p) => p.every((w, k) => tokens[i - p.length + k]?.kind === 'word' && tokens[i - p.length + k].norm === w));
      const first = trigger ? i - trigger.length : i;
      text = { field: 'text', first, last: i, value: unquote(t) };
      mark(first, i);
    }
  });

  // ---- dates and amounts ---------------------------------------------------------------------
  const atoms = findDateAtoms(tokens, context.today, context.locale, (i) => looksLikeAmountContext(tokens, i));
  for (const atom of atoms) mark(atom.start, atom.start + atom.length - 1);
  const amounts = readAmounts(tokens);
  for (const atom of atoms) for (let k = atom.start; k < atom.start + atom.length; k++) tokens[k].used = false;
  const amountPieces: Piece[] = amounts.spans.map((s) => ({ field: 'amount', first: s.first, last: s.last, value: undefined }));
  const dateRanges = readDateRanges(tokens, atoms, context.today).expressions;
  const datePieces: Piece<DateRange>[] = dateRanges.map((e) => ({ field: 'dates', first: e.first, last: e.last, value: e.range }));

  // ---- decided by ----------------------------------------------------------------------------
  const decided: Piece<DecidedBy>[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const phrase = DECIDED_BY_PHRASES.find((p) => p.every((w, k) => wordAt(i + k) === w));
    if (!phrase) continue;
    let j = i + phrase.length;
    while (DECIDED_BY_DETERMINERS.has(wordAt(j))) j++;
    const values: { value: DecidedBy; last: number }[] = [];
    for (;;) {
      const word = wordAt(j);
      const kind = Object.prototype.hasOwnProperty.call(DECIDED_BY_VALUES, word) ? DECIDED_BY_VALUES[word] : undefined;
      if (!kind) break;
      let last = j;
      if (kind === 'fuzzy' && ['reference', 'referenz'].includes(wordAt(j + 1))) last = j + 1;
      values.push({ value: kind === 'fuzzy' ? 'fuzzy_reference' : kind, last });
      j = last + 1;
      const joiner = wordAt(j) || (isFree(j) && tokens[j].kind === 'separator' ? ',' : '');
      if (['or', 'and', 'oder', 'und', ','].includes(joiner) && Object.prototype.hasOwnProperty.call(DECIDED_BY_VALUES, wordAt(j + 1))) j++;
      else break;
    }
    if (values.length === 0) continue;
    const end = values[values.length - 1].last;
    mark(i, end);
    decided.push({ field: 'decidedBy', first: i, last: end, value: values[0].value });
    for (const extra of values.slice(1)) decided.push({ field: 'decidedBy', first: i, last: end, value: extra.value });
    i = end;
  }

  // ---- accounts ------------------------------------------------------------------------------
  const accountPieces: Piece<string>[] = [];
  const knownAccounts = new Map(context.accounts.map((a) => [a.account, a.account]));
  for (let i = 0; i < tokens.length; i++) {
    if (!ACCOUNT_WORDS.has(wordAt(i))) continue;
    let j = i + 1;
    const ids: string[] = [];
    for (;;) {
      const t = tokens[j];
      if (t && !t.used && t.kind === 'number' && knownAccounts.has(t.norm)) {
        ids.push(t.norm);
        j++;
        const joiner = wordAt(j) || (isFree(j) && tokens[j].kind === 'separator' ? ',' : '');
        if (['and', 'und', 'or', 'oder', ','].includes(joiner) && isFree(j + 1) && tokens[j + 1].kind === 'number' && knownAccounts.has(tokens[j + 1].norm)) j++;
        else break;
      } else break;
    }
    if (ids.length > 0) {
      mark(i, j - 1);
      for (const id of ids) accountPieces.push({ field: 'account', first: i, last: j - 1, value: id });
      i = j - 1;
      continue;
    }
    // By name: "account Rent". The longest run of words that fits an account.
    for (let end = Math.min(tokens.length - 1, i + 4); end > i; end--) {
      const run = tokens.slice(i + 1, end + 1);
      if (run.some((t) => t.used || t.kind !== 'word')) continue;
      const words = run.map((t) => t.norm).filter((w) => !JOIN_WORDS.has(w));
      if (words.length === 0) continue;
      const match = matchName(accountIndex, words, []);
      if (!match) continue;
      mark(i, end);
      if (match.candidates.length === 1) accountPieces.push({ field: 'account', first: i, last: end, value: match.candidates[0] });
      else ambiguous.push({ word: sourceOf(sentence, tokens[i + 1], tokens[end]), candidates: match.candidates });
      i = end;
      break;
    }
  }

  // ---- partners ------------------------------------------------------------------------------
  const canStart = (t: Token) =>
    t.kind === 'number'
      ? false
      : !STOP_WORDS.has(t.norm) &&
        !COMMAND_WORDS.has(t.norm) &&
        !JOIN_WORDS.has(t.norm) &&
        !LEGAL_FORMS.has(t.norm) &&
        !RESERVED.has(t.norm) &&
        !phraseHeads.has(t.norm) &&
        !isDateWord(t.norm);
  const partnerPieces: Piece<string>[] = [];
  const partnerSpans = findPartners(tokens, partnerIndex, canStart);
  for (const span of partnerSpans) mark(span.first, span.last);

  // ---- the known words: targets, kinds, statuses, question types -----------------------------------
  const byHead = new Map<string, typeof phrases>();
  for (const phrase of phrases) byHead.set(phrase.words[0], [...(byHead.get(phrase.words[0]) ?? []), phrase]);
  const nouns: Piece<{ target: ViewTarget; kind?: InvoiceKind }>[] = [];
  const statuses: Piece<AnyStatus>[] = [];
  const questionTypes: Piece<DecisionType>[] = [];
  for (let i = 0; i < tokens.length; i++) {
    const head = wordAt(i);
    if (!head) continue;
    const phrase = (byHead.get(head) ?? []).find((p) => p.words.every((w, k) => wordAt(i + k) === w));
    if (!phrase) continue;
    const last = i + phrase.words.length - 1;
    const effect: Effect = phrase.effect;
    mark(i, last);
    if (effect.type === 'noun') nouns.push({ field: effect.kind ? 'kind' : 'target', first: i, last, value: { target: effect.target, kind: effect.kind } });
    else if (effect.type === 'status') statuses.push({ field: 'status', first: i, last, value: effect.status });
    else if (effect.type === 'questionType') questionTypes.push({ field: 'questionType', first: i, last, value: effect.questionType });
    i = last;
  }

  // ---- free text -----------------------------------------------------------------------------
  for (let i = 0; i < tokens.length && text === null; i++) {
    const trigger = FREE_TEXT_TRIGGERS.find((p) => p.every((w, k) => wordAt(i + k) === w));
    if (!trigger) continue;
    const start = i + trigger.length;
    let end = start - 1;
    while (end - start < 3 && isFree(end + 1) && (tokens[end + 1].kind === 'word' || tokens[end + 1].kind === 'number') && !STOP_WORDS.has(tokens[end + 1].norm) && !COMMAND_WORDS.has(tokens[end + 1].norm)) end++;
    if (end < start) continue;
    text = { field: 'text', first: i, last: end, value: sourceOf(sentence, tokens[start], tokens[end]) };
    mark(i, end);
  }

  // ---- the target ----------------------------------------------------------------------------
  const strong = nouns.filter((n) => STRONG_TARGETS.includes(n.value.target));
  const weak = nouns.filter((n) => !STRONG_TARGETS.includes(n.value.target));
  let target: ViewTarget;
  let targetSource: ParsedView['targetSource'] = 'sentence';
  const kinds: Piece<InvoiceKind>[] = [];
  const targetPieces: Piece[] = [];
  if (strong.length > 0) {
    target = strong[0].value.target;
    for (const n of strong) {
      if (n.value.target !== target) unknownSpans.push({ first: n.first, last: n.last });
      else if (n.value.kind) kinds.push({ field: 'kind', first: n.first, last: n.last, value: n.value.kind });
      else if (n === strong[0] || !targetPieces.length) targetPieces.push({ field: 'target', first: n.first, last: n.last, value: undefined });
    }
    if (kinds.length === 0 && (target === 'invoices' || target === 'vat')) {
      for (const n of weak) kinds.push({ field: 'kind', first: n.first, last: n.last, value: n.value.target === 'customers' ? 'sales' : 'supplier' });
    } else {
      for (const n of weak) mark(n.first, n.last);
    }
  } else if (weak.length > 0) {
    target = weak[0].value.target;
    targetPieces.push({ field: 'target', first: weak[0].first, last: weak[0].last, value: undefined });
    for (const n of weak.slice(1)) if (n.value.target !== target) unknownSpans.push({ first: n.first, last: n.last });
  } else if (questionTypes.length > 0) {
    target = 'questions';
  } else if (context.screen !== undefined) {
    target = context.screen;
    targetSource = 'screen';
  } else if (accountPieces.length > 0 || ambiguous.some((a) => a.candidates.every((c) => knownAccounts.has(c)))) {
    target = 'accounts';
    targetSource = 'default';
  } else {
    target = 'invoices';
    targetSource = 'default';
  }

  // ---- what the target can be filtered by ----------------------------------------------------------
  const supported = SUPPORTS[target];
  const allowedStatuses = STATUSES_OF[target];
  const allowedKinds: readonly InvoiceKind[] = target === 'invoices' ? ['sales', 'credit_notes', 'supplier'] : target === 'vat' ? ['sales', 'supplier'] : [];
  const keep = <V,>(pieces: Piece<V>[], ok: (v: V) => boolean = () => true): Piece<V>[] =>
    pieces.filter((p) => {
      const good = supported.includes(p.field) && ok(p.value);
      if (!good) unknownSpans.push({ first: p.first, last: p.last });
      return good;
    });

  const keptStatus = keep(statuses, (s) => allowedStatuses.includes(s));
  const keptKinds = keep(kinds, (k) => allowedKinds.includes(k));
  const keptTypes = keep(questionTypes);
  const keptDecided = keep(decided);
  const keptAccounts = keep(accountPieces);
  // A name is matched against the partners that fit what is asked: sales invoices and customers take
  // customers only, supplier invoices and suppliers take suppliers only; anything else keeps both.
  const kindsAsked = unique2(kinds.map((k) => k.value).filter((k) => allowedKinds.includes(k)));
  const wantType: Partner['type'] | null =
    target === 'customers' || (kindsAsked.length > 0 && kindsAsked.every((k) => k === 'sales'))
      ? 'customer'
      : target === 'suppliers' || (kindsAsked.length > 0 && kindsAsked.every((k) => k === 'supplier'))
        ? 'supplier'
        : null;
  const typedIndex = wantType ? restrictIndex(partnerIndex, new Set(context.partners.filter((p) => p.type === wantType).map((p) => p.id))) : partnerIndex;
  for (const span of partnerSpans as PartnerSpan[]) {
    const candidates = (span.written && wantType ? matchName(typedIndex, span.written.content, span.written.legal)?.candidates : undefined) ?? span.candidates;
    if (candidates.length === 1) {
      partnerPieces.push({ field: 'partner', first: span.first, last: span.last, value: candidates[0] });
    } else {
      ambiguous.push({ word: sourceOf(sentence, tokens[span.first], tokens[span.last]), candidates });
    }
  }
  const keptPartners = keep(partnerPieces);
  const keptAmount = keep(amountPieces);
  const dateKeep = datePieces.length > 0 && supported.includes('dates');
  const keptDates = dateKeep ? [datePieces[0]] : [];
  datePieces.forEach((p, index) => {
    if (!dateKeep || index > 0) unknownSpans.push({ first: p.first, last: p.last });
  });
  const keptText = text !== null && supported.includes('text') ? [text as Piece<string>] : [];
  if (text !== null && keptText.length === 0) unknownSpans.push({ first: (text as Piece<string>).first, last: (text as Piece<string>).last });
  for (const span of amounts.rejected) unknownSpans.push(span);
  if (!supported.includes('amount') || keptAmount.length === 0) {
    /* the pieces were already reported by `keep` */
  }

  const unique = <T,>(values: T[]) => [...new Set(values)];
  const amount: AmountRange | null = keptAmount.length > 0 ? amounts.range : null;
  const partnerIds = unique(keptPartners.map((p) => p.value));
  const filter = buildFilter(target, {
    kinds: unique(keptKinds.map((p) => p.value)),
    partnerIds,
    amount,
    dates: keptDates[0]?.value ?? null,
    status: unique(keptStatus.map((p) => p.value)),
    accounts: unique(keptAccounts.map((p) => p.value)),
    decidedBy: unique(keptDecided.map((p) => p.value)),
    questionTypes: unique(keptTypes.map((p) => p.value)),
    text: keptText[0]?.value ?? null,
  });

  // ---- what was understood, in the order written ---------------------------------------------------
  const chipPieces: Piece<unknown>[] = [
    ...targetPieces,
    ...keptKinds,
    ...keptPartners,
    ...keptAmount,
    ...keptDates,
    ...keptStatus,
    ...keptAccounts,
    ...keptDecided,
    ...keptTypes,
    ...keptText,
  ];
  const seen = new Set<string>();
  const understood: Chip[] = [];
  for (const piece of chipPieces.sort((a, b) => a.first - b.first)) {
    const key = `${piece.field}:${piece.first}:${piece.last}`;
    if (seen.has(key)) continue;
    seen.add(key);
    understood.push({ kind: piece.field, source: sourceOf(sentence, tokens[piece.first], tokens[piece.last]) });
  }

  // ---- what was not understood ---------------------------------------------------------------------
  // Each reported span is its own group; loose words that sit next to each other form one group.
  const group = new Map<number, number>();
  unknownSpans.forEach((span, n) => {
    for (let k = span.first; k <= span.last; k++) group.set(k, n);
  });
  const isPunctuation = (t: Token) => t.kind === 'symbol' && ['&', '-', '–', '—'].includes(t.text);
  let loose = unknownSpans.length;
  let previousLoose = -2;
  tokens.forEach((t, i) => {
    if (group.has(i) || t.used || t.kind === 'separator' || isPunctuation(t)) return;
    if (t.kind === 'word' && (STOP_WORDS.has(t.norm) || COMMAND_WORDS.has(t.norm))) return;
    if (previousLoose !== i - 1) loose++;
    group.set(i, loose);
    previousLoose = i;
  });
  const unknown: string[] = [];
  const spans = new Map<number, { first: number; last: number }>();
  for (const [i, id] of [...group.entries()].sort((a, b) => a[0] - b[0])) {
    const span = spans.get(id);
    if (span) span.last = i;
    else spans.set(id, { first: i, last: i });
  }
  for (const span of [...spans.values()].sort((a, b) => a.first - b.first)) unknown.push(sourceOf(sentence, tokens[span.first], tokens[span.last]));

  return { target, targetSource, filter, understood, unknown: [...new Set(unknown)], ambiguous };
}

interface Parts {
  kinds: InvoiceKind[];
  partnerIds: string[];
  amount: AmountRange | null;
  dates: DateRange | null;
  status: AnyStatus[];
  accounts: string[];
  decidedBy: DecidedBy[];
  questionTypes: DecisionType[];
  text: string | null;
}

function buildFilter(target: ViewTarget, p: Parts): ViewFilter {
  switch (target) {
    case 'invoices':
      return { target, kinds: p.kinds, partnerIds: p.partnerIds, amount: p.amount, dates: p.dates, status: p.status as InvoiceStatus[], accounts: p.accounts, decidedBy: p.decidedBy, text: p.text };
    case 'bank_transactions':
      return { target, partnerIds: p.partnerIds, amount: p.amount, dates: p.dates, status: p.status as BankStatus[], decidedBy: p.decidedBy, text: p.text };
    case 'accounts':
      return { target, accounts: p.accounts, amount: p.amount, text: p.text };
    case 'customers':
    case 'suppliers':
      return { target, partnerIds: p.partnerIds, text: p.text };
    case 'vat':
      return { target, kinds: p.kinds.filter((k): k is 'sales' | 'supplier' => k !== 'credit_notes'), partnerIds: p.partnerIds, amount: p.amount, dates: p.dates, text: p.text };
    case 'questions':
      return { target, partnerIds: p.partnerIds, amount: p.amount, questionTypes: p.questionTypes, status: p.status as QuestionStatus[], text: p.text };
  }
}
