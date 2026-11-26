import type { Summary } from '../../data/types';
import type { TimelineStatus } from '../../components/Timeline/Timeline.types';

type Params = Record<string, string | number>;
type Translate = (key: string, params?: Params) => string;

/** One row of the replay: what the load is, what it did, and how it ended. Built only from the summary. */
export interface ArrivalStep {
  key: string;
  title: string;
  status: TimelineStatus;
  did: string;
  result: string;
  /** One more sentence for the details: what the tax advisor's full version adds, or what the failed load left untouched. Empty when there is none. */
  detail: string;
  /** The day the load finished, in the customer's locale; empty when the summary has no usable time. */
  when: string;
}

interface Options {
  summary: Summary;
  t: Translate;
  locale: string;
  /** The tax advisor sees file names and every row count; the others see the plain version. */
  full: boolean;
  has: (key: string) => boolean;
}

const KNOWN_KINDS = ['initial_export', 'delta_export', 'bank_statement'];

const dayOf = (iso: string | undefined, locale: string): string => {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
  } catch {
    return '';
  }
};

export function buildSteps({ summary, t, locale, full, has }: Options): ArrivalStep[] {
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const counts = summary.counts;
  const steps: ArrivalStep[] = summary.loads.map((load) => {
    const kind = KNOWN_KINDS.includes(load.kind) && has(`arrival.load.${load.kind}.title`) ? load.kind : 'other';
    const retry = kind === 'bank_statement' && Boolean(load.retry_of);
    const base = retry ? 'arrival.load.bank_statement.retry' : `arrival.load.${kind}`;
    const file = load.file ?? '';
    const rows = load.rows_processed_before_failure;
    const params: Params = {
      id: load.id,
      file,
      rows: rows === undefined ? '' : number(rows),
      invoices: number(counts.invoices_loaded),
      partners: number(counts.partners_loaded),
      duplicates: number(counts.duplicate_rows_removed),
      corrected: number(counts.invoices_corrected_in_later_export),
      matched: number(counts.bank_transactions_matched),
      loaded: number(counts.bank_transactions_loaded),
    };
    params.rows = kind === 'initial_export' ? number(counts.invoice_rows_read) : params.rows;

    const status: TimelineStatus = load.status === 'succeeded' ? 'done' : load.status === 'failed' ? 'failed' : 'running';
    let resultKey: string;
    if (status === 'running') resultKey = 'arrival.load.running.result';
    else if (status === 'failed') resultKey = kind === 'bank_statement' ? 'arrival.load.bank_statement.failed.result' : rows === undefined ? 'arrival.load.other.failed.result' : 'arrival.load.other.failed.rows.result';
    else if (kind === 'other') resultKey = 'arrival.load.other.succeeded.result';
    else resultKey = `${base}.result`;
    const detailKey = status === 'failed' && kind === 'bank_statement' ? `${base}.failed.detail` : full && status === 'done' && has(`${base}.detail.full`) ? `${base}.detail.full` : '';

    const title = retry ? t('arrival.load.bank_statement.retry.title') : t(`arrival.load.${kind}.title`, params);
    const did = t(full && file && has(`${base}.did.file`) ? `${base}.did.file` : `${base}.did`, params);
    return { key: load.id, title, status, did, result: t('arrival.result', { result: t(resultKey, params) }), detail: detailKey && has(detailKey) ? t(detailKey, params) : '', when: dayOf(load.finished_at, locale) };
  });

  if (summary.balance_check) {
    const balanced = summary.balance_check.balanced;
    steps.push({
      key: 'checks',
      title: t('arrival.checks.title'),
      status: balanced ? 'done' : 'failed',
      did: t('arrival.checks.did'),
      result: t('arrival.result', { result: t(balanced ? 'arrival.checks.balanced.result' : 'arrival.checks.unbalanced.result') }),
      detail: '',
      when: '',
    });
  }
  return steps;
}
