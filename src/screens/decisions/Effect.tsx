import { useId } from 'react';
import type { ReactNode } from 'react';
import { Table } from '../../components';
import type { TableColumn } from '../../components';
import { useAppData } from '../../app/AppData';
import { useT } from '../../profile';
import { Figure } from './Figure';
import { useCountryName } from './country';
import { invoiceTarget, targetOfTotal, transactionTarget } from './model';
import type { CombinedEffect } from './model';

/** A table cell that already is what it should show. */
const show = (value: unknown) => value as ReactNode;

const TOTAL_LABEL_KEYS: Record<string, string> = {
  openReceivables: 'decisions.effect.total.openReceivables',
  openCreditNotes: 'decisions.effect.total.openCreditNotes',
  openPayables: 'decisions.effect.total.openPayables',
};

/**
 * What an answer does to the books, before it is confirmed (F4): what the option does in words, the
 * totals it touches before and after, and, plainly, what the data can't tell. `hideTitle` is for an
 * effect that sits under a toggle with the same words: the title stays for screen readers.
 */
export function Effect({ effect, headingLevel = 2, titleKey = 'decisions.effect.title', hideTitle = false }: { effect: CombinedEffect; headingLevel?: 2 | 3; titleKey?: string; hideTitle?: boolean }) {
  const t = useT();
  const countryName = useCountryName();
  const { books } = useAppData();
  const headingId = useId();
  const Heading = `h${headingLevel}` as 'h2' | 'h3';

  const lineText = (key: string, params: Record<string, string | number>) => {
    const from = typeof params.from === 'string' ? params.from : undefined;
    const to = typeof params.to === 'string' ? params.to : undefined;
    const country = typeof params.country === 'string' && /^[A-Z]{2}$/.test(params.country) ? countryName(params.country) : undefined;
    return t(key, {
      ...params,
      ...(country !== undefined ? { country } : {}),
      ...(from !== undefined ? { fromName: books.accountById.get(from)?.name ?? from } : {}),
      ...(to !== undefined ? { toName: books.accountById.get(to)?.name ?? to } : {}),
    });
  };

  const single = effect.count === 1 ? effect.records.find((r) => r.kind === 'invoice' || r.kind === 'transaction') : undefined;
  const amountTarget = single ? (single.kind === 'invoice' ? invoiceTarget(single.id) : transactionTarget(single.id)) : undefined;

  const columns: TableColumn[] = [
    { key: 'what', label: t('decisions.effect.what'), render: show },
    { key: 'before', label: t('decisions.effect.before'), align: 'right', render: show },
    { key: 'after', label: t('decisions.effect.after'), align: 'right', render: show },
  ];
  const rows = effect.totals.map((change, index) => {
    const target = targetOfTotal(change);
    const name = change.account === undefined ? undefined : (books.accountById.get(change.account)?.name ?? change.account);
    const what = change.account === undefined ? t(TOTAL_LABEL_KEYS[change.key]) : t('decisions.effect.total.account', { name: name ?? '', account: change.account });
    return {
      key: `${change.key}:${change.account ?? ''}:${index}`,
      what,
      before: <Figure cents={change.before.cents} currency={change.before.currency} label={what} target={target} align="end" />,
      after: <Figure cents={change.after.cents} currency={change.after.currency} label={what} target={target} align="end" provisionalLabel={t('decisions.effect.afterLabel')} />,
    };
  });

  return (
    <section className="ds-decisions__section ds-decisions__effect" aria-labelledby={headingId}>
      <Heading id={headingId} className={hideTitle ? 'ds-decisions__heading ds-decisions__sr' : 'ds-decisions__heading'}>
        {t(titleKey)}
      </Heading>

      {effect.status === 'needsChoice' && <p className="ds-decisions__text">{t(effect.choose === 'creditNote' ? 'decisions.effect.needsChoice.creditNote' : 'decisions.effect.needsChoice.invoice')}</p>}

      {effect.status !== 'needsChoice' && (
        <ul className="ds-decisions__lines">
          {effect.summaries.map((line) => (
            <li key={`${line.key}${JSON.stringify(line.params)}`}>
              {effect.summaries.length > 1 ? t('decisions.effect.of', { text: lineText(line.key, line.params), count: line.count, total: effect.count }) : lineText(line.key, line.params)}
            </li>
          ))}
        </ul>
      )}

      {effect.status === 'derived' && effect.noChange && effect.summaries.length === 0 && <p className="ds-decisions__text">{t('decisions.effect.noChange')}</p>}

      {effect.amount && amountTarget && (
        <p className="ds-decisions__text ds-decisions__inline">
          <span>{t('decisions.effect.amount')}</span>
          <Figure cents={effect.amount.cents} currency={effect.amount.currency} label={t('decisions.effect.amount')} target={amountTarget} />
        </p>
      )}

      {rows.length > 0 && <Table columns={columns} rows={rows} size="sm" />}

      {effect.unknownKeys.length > 0 && (
        <div className="ds-decisions__unknown">
          <p className="ds-decisions__subheading">{t('decisions.effect.unknown')}</p>
          <ul className="ds-decisions__lines">
            {effect.unknownKeys.map((key) => (
              <li key={key}>{t(key === 'effect.unknown.vatTreatment' ? (effect.summaries.some((s) => s.key.startsWith('effect.missingCountry')) ? 'effect.unknown.vatTreatment.country' : 'effect.unknown.vatTreatment.account') : key)}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/**
 * What the answer does, in one line, for above the confirm button (F4): the first thing it does, in
 * words; and where nothing in the books changes, that. The details stay behind "What changes in your books".
 */
export function EffectLine({ effect }: { effect: CombinedEffect }) {
  const t = useT();
  const countryName = useCountryName();
  const { books } = useAppData();
  if (effect.status === 'needsChoice') return null;
  const first = effect.summaries[0];
  const named = (id: unknown) => (typeof id === 'string' ? (books.accountById.get(id)?.name ?? id) : undefined);
  const sentence = first
    ? t(first.key, { ...first.params, ...(typeof first.params.country === 'string' && /^[A-Z]{2}$/.test(first.params.country) ? { country: countryName(first.params.country) } : {}), ...(named(first.params.from) !== undefined ? { fromName: named(first.params.from)! } : {}), ...(named(first.params.to) !== undefined ? { toName: named(first.params.to)! } : {}) })
    : '';
  // The sentence already says when nothing changes; the plain line is only for an effect with no sentence.
  const extra = !sentence && effect.noChange && effect.status === 'derived' ? t('decisions.effect.noChange') : null;
  return (
    <p className="ds-decisions__effect-line">
      {sentence} {extra}
    </p>
  );
}
