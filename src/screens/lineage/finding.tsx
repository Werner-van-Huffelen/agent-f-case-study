import { useState } from 'react';
import { Button } from '../../components';
import { findingLineage } from '../../domain';
import type { FindingLineage } from '../../domain';
import { Money, Row, Rows, Section } from './shared';
import type { LineageView, ViewContext } from './shared';

const PAGE = 100;

/** Where a finding came from: the records the checks found it in, and the amounts it adds up. */
export function findingView(ctx: ViewContext, id: string): LineageView | null {
  const { t, books } = ctx;
  const lineage = findingLineage(books, id);
  if (!lineage) return null;
  const { finding } = lineage;
  return {
    title: t('lineage.title.finding', { title: t(finding.titleKey, finding.params) }),
    crumbs: [{ key: 'finding', label: t('lineage.breadcrumb.finding') }],
    tabs: [{ key: 'where', label: t('lineage.tab.where') }],
    render: () => <Finding ctx={ctx} lineage={lineage} />,
  };
}

function Finding({ ctx, lineage }: { ctx: ViewContext; lineage: FindingLineage }) {
  const { t, has } = ctx;
  const { finding, records, missing } = lineage;
  const [shown, setShown] = useState(PAGE);
  const details = ['cause', 'reported']
    .map((name) => (name in finding.params ? `finding.${finding.kind}.${name}.${finding.params[name]}` : ''))
    .filter((key) => key && has(key));
  const rest = records.length - shown;

  return (
    <>
      <Section>
        <p className="ds-lineage__note">{[t(finding.whyKey, finding.params), ...details.map((key) => t(key, finding.params))].join(' ')}</p>
        <Rows>
          {finding.amounts.map((amount, index) => (
            <Row key={`${amount.key}-${amount.currency}-${index}`} label={t(amount.key)}>
              <Money value={amount} />
            </Row>
          ))}
        </Rows>
      </Section>

      <Section title={t('lineage.finding.records')} intro={t('lineage.finding.records.intro', { count: finding.count })}>
        {records.length === 0 ? (
          <p className="ds-lineage__note">{t('lineage.finding.records.none')}</p>
        ) : (
          <ul className="ds-lineage__list">
            {records.slice(0, shown).map((record) => (
              <li key={`${record.kind}-${record.id}`} className="ds-lineage__item">
                <span>{record.id}</span>
                <Money
                  value={record.amount}
                  label={t(record.kind === 'invoice' ? 'lineage.finding.record.invoice' : 'lineage.finding.record.transaction', { id: record.id })}
                  open={{ kind: record.kind, id: record.id }}
                />
              </li>
            ))}
          </ul>
        )}
        {records.length > PAGE && <p className="ds-lineage__note">{t('lineage.account.posting.shown', { shown: Math.min(shown, records.length), total: records.length })}</p>}
        {rest > 0 && (
          <Button hierarchy="secondary" size="sm" onClick={() => setShown(shown + PAGE)}>
            {t('lineage.account.posting.more', { count: Math.min(PAGE, rest) })}
          </Button>
        )}
        {missing > 0 && <p className="ds-lineage__note">{t('lineage.finding.records.missing', { count: missing })}</p>}
      </Section>
    </>
  );
}
