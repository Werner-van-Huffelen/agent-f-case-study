import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useApp } from './AppState';
import { formatHash, parseHash } from './hash';
import type { Location } from './hash';
import type { LineageTarget as RecordTarget } from '../domain';
import type { InvoiceFilter } from '../screens/books/filter';
import type { BankFilter } from '../screens/bank/filter';
import type { AccountFilter } from '../screens/accounts/filter';
import type { PartnerFilter } from '../screens/customers/filter';
import type { VatFilter } from '../screens/vat/filter';
import type { View } from './views';

// What a lineage panel is opened on is one type for every screen and the guide: it lives in the domain.
/** A partner's open amount: the open invoices behind it. The dates narrow it to the invoices of a period. */
export interface PartnerTarget {
  kind: 'partner';
  id: string;
  dateFrom?: string;
  dateTo?: string;
}

/**
 * The rows behind a total of a filtered list: the screen, the typed filter it had on, and for the lists with
 * two figures (debit and credit, output and input VAT) which one. `id` names the selection, so the panel can tell two apart.
 */
export type SelectionTarget = { kind: 'selection'; id: string; /** A title of its own, where the list isn't a figure's breakdown. */ title?: string; measure?: 'debit' | 'credit' | 'output' | 'input' | 'net' | 'vat' | 'gross' | 'excess' | 'difference' } & (
  | { screen: 'invoices'; filter: InvoiceFilter }
  | { screen: 'bank'; filter: BankFilter }
  | { screen: 'accounts'; filter: AccountFilter }
  | { screen: 'customers' | 'suppliers'; filter: PartnerFilter }
  | { screen: 'vat'; filter: VatFilter }
  /** Exactly these records, named by id (a decision's own invoices or payments), with one figure of each: net, VAT, gross, what a payment paid too much, or the gap to the old system's gross. */
  | { screen: 'records'; filter: { invoiceIds?: string[]; transactionIds?: string[] } }
);

/** What a lineage panel opens on: a record or a total of the books, a partner's open amount, or a filtered selection. */
export type LineageTarget = RecordTarget | PartnerTarget | SelectionTarget;

/** The right-hand panel: the lineage of one thing. The guide is not a panel any more: it is the chat overlay (decision 118), opened with `{ type: 'guide' }` all the same. */
export type Panel = { type: 'guide' } | { type: 'lineage'; target: LineageTarget } | null;

export interface Navigator {
  view: View;
  /** The decision group open on the decisions screen, if any. */
  groupId: string | null;
  panel: Panel;
  /** Opens a screen (and, for the decisions, one group). Adds a history entry unless `replace`. Closes a lineage panel. */
  go: (view: View, options?: { groupId?: string | null; replace?: boolean }) => void;
  /** The guide's chat overlay opens (and is remembered); a lineage panel is for this visit only. */
  openPanel: (panel: NonNullable<Panel>) => void;
  /** Closes the lineage panel. The chat overlay is separate: it has its own hide button. */
  closePanel: () => void;
  /** Shows or hides the guide's chat overlay. */
  toggleGuide: () => void;
}

const NavigatorContext = createContext<Navigator | null>(null);

const currentHash = (): string => (typeof window === 'undefined' ? '' : window.location.hash);

const sameLocation = (a: Location, b: Location): boolean => a.view === b.view && a.groupId === b.groupId;

/**
 * A small state-based navigator, no router. The address hash mirrors the screen, so a reload lands in
 * the same place and the browser's back button works. `defaultView` is used when the hash names no screen.
 */
export function NavigationProvider({ defaultView, children }: { defaultView: View; children: ReactNode }) {
  const { state, actions } = useApp();
  const [location, setLocation] = useState<Location>(() => parseHash(currentHash()) ?? { view: defaultView, groupId: null });
  const [lineage, setLineage] = useState<LineageTarget | null>(null);

  // Make the address say where we are, and follow the browser's back and forward.
  useEffect(() => {
    if (parseHash(currentHash()) === null) window.history.replaceState(null, '', formatHash(location.view, location.groupId));
    const follow = () => {
      const next = parseHash(currentHash());
      if (next) setLocation((previous) => (sameLocation(previous, next) ? previous : next));
    };
    window.addEventListener('hashchange', follow);
    window.addEventListener('popstate', follow);
    return () => {
      window.removeEventListener('hashchange', follow);
      window.removeEventListener('popstate', follow);
    };
    // Only on mount: later changes go through `go`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const go = useCallback<Navigator['go']>((view, options) => {
    const groupId = view === 'decisions' ? (options?.groupId ?? null) : null;
    const hash = formatHash(view, groupId);
    if (options?.replace) window.history.replaceState(null, '', hash);
    else if (currentHash() !== hash) window.history.pushState(null, '', hash);
    setLocation((previous) => (previous.view === view && previous.groupId === groupId ? previous : { view, groupId }));
    setLineage(null);
  }, []);

  const { guideOpen } = state;
  const { setGuideOpen } = actions;
  const panel: Panel = lineage ? { type: 'lineage', target: lineage } : null;

  const openPanel = useCallback<Navigator['openPanel']>(
    (next) => {
      if (next.type === 'guide') setGuideOpen(true);
      else setLineage(next.target);
    },
    [setGuideOpen],
  );
  const closePanel = useCallback(() => {
    setLineage(null);
  }, []);
  const toggleGuide = useCallback(() => setGuideOpen(!guideOpen), [guideOpen, setGuideOpen]);

  const value = useMemo<Navigator>(
    () => ({ view: location.view, groupId: location.groupId, panel, go, openPanel, closePanel, toggleGuide }),
    // `panel` is rebuilt every render; its parts are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [location, lineage, go, openPanel, closePanel, toggleGuide],
  );
  return <NavigatorContext.Provider value={value}>{children}</NavigatorContext.Provider>;
}

export function useNavigator(): Navigator {
  const value = useContext(NavigatorContext);
  if (!value) throw new Error('useNavigator needs a NavigationProvider above it.');
  return value;
}
