import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Button, Skeleton } from '../components';
import { findWhileChecking, groupDecisions, loadBooks } from '../domain';
import type { Books, DecisionGroup, Finding, PriorityRules } from '../domain';
import { resolvePriorityRules, useProfile, useT } from '../profile';
import { useApp } from './AppState';

/** The books and what the domain derives from them once, for every screen. */
export interface AppData {
  books: Books;
  rules: PriorityRules;
  /** The open questions in groups, in the order the profile's rules give. */
  groups: DecisionGroup[];
  findings: Finding[];
  /** The profile's display name, else the engine's company name. */
  company: string;
}

const AppDataContext = createContext<AppData | null>(null);

type Loading = { status: 'loading' } | { status: 'error' } | { status: 'ready'; books: Books };

interface AppDataProviderProps {
  /** Where the books come from. Defaults to the data adapter; tests pass their own. */
  load?: () => Promise<Books>;
  children: ReactNode;
}

/**
 * Loads the books. While the API functions resolve, a skeleton; if they fail, an error with a retry
 * (F14). The children render only with the books in hand, so screens never deal with half-loaded data.
 */
export function AppDataProvider({ load = loadBooks, children }: AppDataProviderProps) {
  const profile = useProfile();
  const t = useT();
  const [loading, setLoading] = useState<Loading>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading((previous) => (previous.status === 'loading' ? previous : { status: 'loading' }));
    load().then(
      (books) => current && setLoading({ status: 'ready', books }),
      () => current && setLoading({ status: 'error' }),
    );
    return () => {
      current = false;
    };
  }, [load, attempt]);

  const books = loading.status === 'ready' ? loading.books : null;
  const data = useMemo<AppData | null>(() => {
    if (!books) return null;
    const rules = resolvePriorityRules(profile);
    return {
      books,
      rules,
      groups: groupDecisions(books, rules),
      findings: findWhileChecking(books),
      company: profile.displayName ?? books.summary.customer.name,
    };
  }, [books, profile]);

  if (loading.status === 'error') {
    return (
      <div className="ds-app__status">
        <Alert
          variant="error"
          title={t('shell.error.title')}
          action={
            <Button hierarchy="secondary" size="sm" onClick={() => setAttempt((n) => n + 1)}>
              {t('shell.error.retry')}
            </Button>
          }
        >
          {t('shell.error.description')}
        </Alert>
      </div>
    );
  }
  if (!data) {
    return (
      <div className="ds-app__status">
        <Skeleton variant="block" size="lg" label={t('shell.loading')} />
        <Skeleton lines={3} />
      </div>
    );
  }
  return <AppDataContext.Provider value={data}>{children}</AppDataContext.Provider>;
}

export function useAppData(): AppData {
  const value = useContext(AppDataContext);
  if (!value) throw new Error('useAppData needs an AppDataProvider above it.');
  return value;
}

export interface OpenCounts {
  /** Questions still open, after the answers given in this walkthrough. */
  total: number;
  /** Open questions per tier, in the profile's tier order; tiers with nothing open are left out. */
  byTier: { tier: string; count: number; firstGroupId: string }[];
  /** Findings from "found while checking". */
  findings: number;
}

/** Open questions (total and per tier) and findings, for the sidebar and the screens. Decided questions don't count. */
export function useOpenCounts(): OpenCounts {
  const { groups, findings, rules } = useAppData();
  const { state } = useApp();
  return useMemo(() => {
    const perTier = new Map<string, { count: number; firstGroupId: string }>();
    let total = 0;
    for (const group of groups) {
      const open = group.decisionIds.filter((id) => !(id in state.decisions)).length;
      if (open === 0) continue;
      total += open;
      const entry = perTier.get(group.tier);
      if (entry) entry.count += open;
      else perTier.set(group.tier, { count: open, firstGroupId: group.id });
    }
    const order = [...rules.tiers, ...[...perTier.keys()].filter((tier) => !rules.tiers.includes(tier))];
    const byTier = order.filter((tier) => perTier.has(tier)).map((tier) => ({ tier, ...perTier.get(tier)! }));
    return { total, byTier, findings: findings.length };
  }, [groups, findings, rules, state.decisions]);
}
