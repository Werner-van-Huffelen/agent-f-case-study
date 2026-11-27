// The words for a filter: the chips under "how I understood you". All text goes through t().
import type { DecidedBy, DecisionType } from '../../data/types';
import type { Params } from '../../profile/translate';
import type { AmountRange, ChipKind, DateRange, ViewFilter } from './types';
import { VIEW_TARGETS } from './types';
import { parseIso } from './dates';

export interface ChipText {
  kind: ChipKind;
  text: string;
}

export interface DescribeOptions {
  /** For numbers, for example `de-DE`. Default `en`. */
  locale?: string;
  /** For the words in dates ("Mar", "März"): the interface language with the number format's region, for example `en-DE`. Default: `locale`. */
  dateLocale?: string;
  /** What to show for a partner id, for example its name. Default: the id. */
  partnerLabel?: (id: string) => string;
  /** What to show for an account number, for example its name. Default: the number. */
  accountLabel?: (id: string) => string;
}

const DECIDED_BY: DecidedBy[] = ['rule', 'model', 'person', 'fuzzy_reference'];
const QUESTION_TYPES: DecisionType[] = [
  'malformed_vat_id',
  'missing_country',
  'overpayment',
  'possible_duplicate_partner',
  'rounding_difference',
  'uncertain_classification',
  'unexplained_refund',
  'unmatched_receipt',
];
const STATUSES = ['open', 'paid', 'no_payment_found', 'corrected', 'waiting_on_question', 'matched', 'unmatched'];

/** Every string key `describeFilter` can ask for. */
export const VIEW_STRING_KEYS: string[] = [
  ...VIEW_TARGETS.map((target) => `views.target.${camel(target)}`),
  ...['sales', 'credit_notes', 'supplier'].map((kind) => `views.kind.${camel(kind)}`),
  ...['kinds', 'partner', 'partners', 'amount', 'dates', 'status', 'account', 'accounts', 'decidedBy', 'questionTypes', 'text'].map((c) => `views.chip.${c}`),
  ...['over', 'under', 'atLeast', 'atMost', 'between', 'both'].map((a) => `views.amount.${a}`),
  ...['on', 'between', 'since', 'until'].map((d) => `views.dates.${d}`),
  ...STATUSES.map((s) => `views.status.${camel(s)}`),
  ...DECIDED_BY.map((d) => `views.decidedBy.${camel(d)}`),
  ...QUESTION_TYPES.map((q) => `views.questionType.${camel(q)}`),
].sort();

const CENTS_PER_UNIT = 100n;

/** String keys are camelCase: `no_payment_found` becomes `noPaymentFound`. */
function camel(id: string): string {
  return id.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
}

/** The first letter in capitals: a profile word like "vendor" starts a chip. */
function sentenceCase(text: string): string {
  return text.charAt(0).toLocaleUpperCase() + text.slice(1);
}

/** Cents as the locale writes them, with the currency when there is one. The value goes to Intl as an exact decimal string. */
export function formatCents(value: bigint, currency: string | null, locale: string): string {
  const negative = value < 0n;
  const size = negative ? -value : value;
  const whole = size / CENTS_PER_UNIT;
  const fraction = size % CENTS_PER_UNIT;
  const decimal = `${negative ? '-' : ''}${whole}${fraction === 0n ? '' : `.${String(fraction).padStart(2, '0')}`}`;
  const digits = { minimumFractionDigits: fraction === 0n ? 0 : 2, maximumFractionDigits: 2 };
  const formatter = new Intl.NumberFormat(locale, currency === null ? digits : { style: 'currency', currency, ...digits });
  return formatter.format(decimal as unknown as number);
}

function formatDate(isoDate: string, locale: string): string {
  const { y, m, d } = parseIso(isoDate);
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
}

type Translate = (key: string, params?: Params) => string;

function describeAmount(range: AmountRange, t: Translate, locale: string): string {
  const money = (cents: bigint) => formatCents(cents, range.currency, locale);
  const lower = range.min === null ? null : t(range.minInclusive ? 'views.amount.atLeast' : 'views.amount.over', { amount: money(range.min) });
  const upper = range.max === null ? null : t(range.maxInclusive ? 'views.amount.atMost' : 'views.amount.under', { amount: money(range.max) });
  if (range.min !== null && range.max !== null) {
    if (range.minInclusive && range.maxInclusive) return t('views.amount.between', { min: money(range.min), max: money(range.max) });
    return t('views.amount.both', { lower: lower ?? '', upper: upper ?? '' });
  }
  return lower ?? upper ?? '';
}

function describeDates(range: DateRange, t: Translate, locale: string): string {
  const { from, to } = range;
  if (from !== null && to !== null) {
    return from === to
      ? t('views.dates.on', { date: formatDate(from, locale) })
      : t('views.dates.between', { from: formatDate(from, locale), to: formatDate(to, locale) });
  }
  if (from !== null) return t('views.dates.since', { from: formatDate(from, locale) });
  return t('views.dates.until', { to: formatDate(to ?? '', locale) });
}

/** The chips for a filter, in a steady order: target, type, partners, amount, dates, then the rest. */
export function describeFilter(filter: ViewFilter, t: Translate, options: DescribeOptions = {}): ChipText[] {
  const locale = options.locale ?? 'en';
  const partnerLabel = options.partnerLabel ?? ((id: string) => id);
  const accountLabel = options.accountLabel ?? ((id: string) => id);
  const chips: ChipText[] = [{ kind: 'target', text: sentenceCase(t(`views.target.${camel(filter.target)}`)) }];
  const list = (values: string[]) => values.join(', ');

  if ('kinds' in filter && filter.kinds.length > 0) {
    chips.push({ kind: 'kind', text: t('views.chip.kinds', { values: list(filter.kinds.map((k) => sentenceCase(t(`views.kind.${camel(k)}`)))) }) });
  }
  if ('partnerIds' in filter && filter.partnerIds.length > 0) {
    chips.push({
      kind: 'partner',
      text: t(filter.partnerIds.length === 1 ? 'views.chip.partner' : 'views.chip.partners', { names: list(filter.partnerIds.map(partnerLabel)) }),
    });
  }
  if ('amount' in filter && filter.amount !== null) {
    chips.push({ kind: 'amount', text: t('views.chip.amount', { value: describeAmount(filter.amount, t, locale) }) });
  }
  if ('dates' in filter && filter.dates !== null) {
    chips.push({ kind: 'dates', text: t('views.chip.dates', { value: describeDates(filter.dates, t, options.dateLocale ?? locale) }) });
  }
  if ('status' in filter && filter.status.length > 0) {
    chips.push({ kind: 'status', text: t('views.chip.status', { values: list(filter.status.map((s) => t(`views.status.${camel(s)}`))) }) });
  }
  if ('accounts' in filter && filter.accounts.length > 0) {
    chips.push({ kind: 'account', text: t(filter.accounts.length === 1 ? 'views.chip.account' : 'views.chip.accounts', { values: list(filter.accounts.map(accountLabel)) }) });
  }
  if ('decidedBy' in filter && filter.decidedBy.length > 0) {
    chips.push({ kind: 'decidedBy', text: t('views.chip.decidedBy', { values: list(filter.decidedBy.map((d) => t(`views.decidedBy.${camel(d)}`))) }) });
  }
  if ('questionTypes' in filter && filter.questionTypes.length > 0) {
    chips.push({ kind: 'questionType', text: t('views.chip.questionTypes', { values: list(filter.questionTypes.map((q) => t(`views.questionType.${camel(q)}`))) }) });
  }
  if (filter.text !== null) chips.push({ kind: 'text', text: t('views.chip.text', { text: filter.text }) });
  return chips;
}
