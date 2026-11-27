import { useEffect, useRef, useState } from 'react';
import { Breadcrumb, EmptyState, SlideoutPanel } from '../../components';
import { useAppData, useNavigator } from '../../app';
import type { LineageTarget } from '../../app';
import { useProfile, useT, wordsLocale } from '../../profile';
import { hasString } from '../../app/titles';
import { accountView } from './account';
import { balanceView } from './balance';
import { findingView } from './finding';
import { invoiceView } from './invoice';
import { openItemsView } from './openitems';
import { partnerView } from './partner';
import { selectionView } from './selection';
import { receivablesView } from './receivables';
import { transactionView } from './transaction';
import { useSeeing } from './shared';
import type { LineageView, ViewContext } from './shared';
import './lineage.css';

/**
 * Where a number came from (F7). A target is one record (`invoice`, `transaction`, `account`, `finding`) or a
 * total on the books (`{ kind: 'total', id }`: the open receivables, credit notes or payables, or one side of
 * the balance). A target the books don't contain says it can't be found.
 */
export function LineagePanel({ target, onClose }: { target: LineageTarget; onClose: () => void }) {
  const t = useT();
  const profile = useProfile();
  const { books } = useAppData();
  const { openPanel } = useNavigator();
  const see = useSeeing();

  const ctx: ViewContext = {
    t,
    books,
    locale: profile.locale,
    wordsLocale: wordsLocale(profile),
    chart: profile.chartOfAccounts,
    has: (key) => hasString(profile, key),
    see,
    open: (next) => openPanel({ type: 'lineage', target: next }),
  };
  const view = buildView(ctx, target);

  // The tab belongs to the target: a new target starts on the first tab.
  const targetKey = `${target.kind}:${target.id}`;
  const [chosen, setChosen] = useState<{ key: string; tab: string }>({ key: targetKey, tab: 'where' });
  const tabs = view?.tabs ?? [];
  const wanted = chosen.key === targetKey ? chosen.tab : 'where';
  const tab = tabs.some((x) => x.key === wanted) ? wanted : (tabs[0]?.key ?? 'where');
  const setTab = (next: string) => setChosen({ key: targetKey, tab: next });

  // Going deeper replaces the target while the panel stays; the button that was pressed is gone, so
  // focus moves to the top of the new content instead of being lost.
  const top = useRef<HTMLDivElement>(null);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    top.current?.focus();
  }, [targetKey]);

  const title = view?.title ?? t('lineage.title.unknown');
  const panelId = () => 'ds-lineage-tabpanel';

  return (
    <SlideoutPanel
      open
      className="ds-lineage"
      onClose={onClose}
      title={title}
      closeLabel={t('lineage.close')}
      tabs={
        view && tabs.length > 1
          ? { items: tabs, value: tab, onChange: setTab, ariaLabel: t('lineage.tabs.label'), id: 'ds-lineage-tabs', panelId }
          : undefined
      }
    >
      <div ref={top} tabIndex={-1} className="ds-lineage__content" aria-label={t('lineage.focus.label')}>
        {view ? (
          <>
            <Breadcrumb items={view.crumbs} ariaLabel={t('lineage.breadcrumb.label')} />
            <div role={tabs.length > 1 ? 'tabpanel' : undefined} id={panelId()} aria-labelledby={tabs.length > 1 ? `ds-lineage-tabs-tab-${tab}` : undefined}>
              {view.render(tab, setTab)}
            </div>
          </>
        ) : (
          <EmptyState title={t('lineage.notfound.title')} description={t('lineage.notfound.description')} />
        )}
      </div>
    </SlideoutPanel>
  );
}

function buildView(ctx: ViewContext, target: LineageTarget): LineageView | null {
  switch (target.kind) {
    case 'invoice':
      return invoiceView(ctx, target.id);
    case 'transaction':
      return transactionView(ctx, target.id);
    case 'account':
      return accountView(ctx, target.id);
    case 'finding':
      return findingView(ctx, target.id);
    case 'partner':
      return partnerView(ctx, target);
    case 'selection':
      return selectionView(ctx, target);
    case 'total':
      switch (target.id) {
        case 'openReceivables':
          return receivablesView(ctx);
        case 'openCreditNotes':
          return openItemsView(ctx, 'creditNotes');
        case 'openPayables':
          return openItemsView(ctx, 'payables');
        case 'balanceDebits':
          return balanceView(ctx, 'debits');
        case 'balanceCredits':
          return balanceView(ctx, 'credits');
        default:
          return null;
      }
    default:
      return null;
  }
}
