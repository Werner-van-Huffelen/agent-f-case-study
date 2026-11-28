import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import type { ReactNode } from 'react';
import { getPermissions, useProfile } from '../profile';
import type { Permissions, RoleView } from '../profile';
import { browserStorage, clearState, initialState, loadState, reducer, saveState } from './state';
import type { AddedRecord, AppState, CompanyDetails, MailConnection, SavedRule, QuickCheckAnswer, QuickCheckItem, StorageLike, HandoverChecks, BankMethod } from './state';
import type { Language } from '../profile';

export interface AppActions {
  /** Stores the role the person is looking as. */
  selectRole: (role: string) => void;
  /** Signs out: back to the sign-in, keeping the progress and the answers (decision 221). */
  signOut: () => void;
  /** Notes that a step has been reached (the furthest one is kept). */
  reachStep: (step: number) => void;
  /** Marks a step done. Completing the arrival (step 1) opens the guide. */
  completeStep: (step: number) => void;
  /** Records one answer for one or more decisions (one answer for a whole group). Does nothing without `canDecide`, or after sign-off. */
  decide: (decisionIds: string[], option: string, groupId?: string, value?: string) => void;
  /** Records that the customer was asked by e-mail (simulated: nothing is sent). The questions stay open. */
  askCustomer: (decisionIds: string[], draft: { to: string; subject: string; body: string }, groupId?: string) => void;
  /** Takes the "asked the customer" state back. */
  withdrawAsk: (decisionIds: string[]) => void;
  /** Takes answers back. Does nothing without `canDecide`, or after sign-off. */
  undo: (decisionIds: string[]) => void;
  setGuideOpen: (open: boolean) => void;
  /** Collapses or expands the sidebar. */
  toggleSidebar: () => void;
  /** Signs the books off as the current role, inviting the given roles to the books (read-only, simulated). Does nothing without `canSignOff`, or when already signed. */
  signOff: (invite?: string[], note?: string) => void;
  /** Records (or, with null, takes back) the quick check's answer for these items. Does nothing without `canDecide`. */
  answerQuickCheck: (items: QuickCheckItem[], answer: QuickCheckAnswer | null) => void;
  /** Saves a view for the current role: the sentence and the filter (`filterToJson`). The same filter twice is one view. */
  saveView: (label: string, filter: string) => void;
  /** Removes one of the current role's saved views. */
  deleteView: (id: string) => void;
  /** Switches the whole UI to this language (null: the profile's own). */
  setLanguage: (language: Language | null) => void;
  /** Marks a finding as read, with an optional note for the tax advisor. Does nothing after sign-off. */
  readFinding: (id: string, note?: string) => void;
  /** Records checks before handing over (decision 201). Does nothing without `canSignOff`, or after sign-off. */
  setHandoverCheck: (checks: Partial<HandoverChecks>) => void;
  /** Connects (simulated) or disconnects the bank account for the bank check (decision 204). Does nothing without `canSignOff`, or after sign-off. */
  connectBank: (method: BankMethod | null, details?: { bank: string; account: string }) => void;
  /** Records how easy the migration was, 1 to 10 (decision 225). */
  rateEase: (score: number) => void;
  /** Takes "read" back. Does nothing after sign-off. */
  unreadFinding: (id: string) => void;
  /** The onboarding overlay is done (finished or skipped). */
  finishOnboarding: () => void;
  /** Connects the mailbox (simulated), or disconnects it with null (decision 199). Does nothing without `canDecide`. */
  connectMail: (mail: Omit<MailConnection, 'by' | 'at'> | null) => void;
  /** Saves the company details. Does nothing without `canDecide`. */
  saveCompany: (company: Omit<CompanyDetails, 'savedAt'>) => void;
  /** Remembers an answer as a rule for the next imports. Does nothing without `canDecide`. */
  saveRule: (rule: Omit<SavedRule, 'by' | 'at'>) => void;
  /** Adds records read from a file (decision 177). Does nothing without `canDecide`. */
  addRecords: (records: Omit<AddedRecord, 'id' | 'by' | 'at'>[]) => void;
  /** Removes a record added from a file. */
  removeAdded: (id: string) => void;
  /** Forgets a rule (decision 176). Does nothing without `canDecide`. */
  removeRule: (description: string) => void;
  /** Back to the start of the walkthrough: no role, no progress, no decisions. */
  reset: () => void;
}

interface AppContextValue {
  state: AppState;
  actions: AppActions;
  permissions: Permissions;
  customerId: string;
  /** The app's clock (a test's own, when it passes one). */
  now: () => Date;
}

const AppContext = createContext<AppContextValue | null>(null);

interface AppStateProviderProps {
  /** Where progress is kept. Defaults to localStorage; pass null for none, or a fake in tests. */
  storage?: StorageLike | null;
  /** The clock, for the time a decision or sign-off is recorded. */
  now?: () => Date;
  children: ReactNode;
}

const systemClock = (): Date => new Date();

/** The app's one store, per customer (the active profile's id), saved after every change. */
export function AppStateProvider({ storage, now = systemClock, children }: AppStateProviderProps) {
  const profile = useProfile();
  const store = storage === undefined ? browserStorage() : storage;
  const customerId = profile.id;

  const [state, dispatch] = useReducer(reducer, undefined, () => loadState(store, customerId));

  const permissions = useMemo(() => getPermissions(profile, state.role ?? ''), [profile, state.role]);
  // The actions read the latest permissions and clock without changing identity. Set while rendering,
  // not in an effect, so a child's effect in the same commit already sees the current role.
  const live = useRef({ permissions, now, store, customerId, signedOff: state.signedOff !== null, role: state.role ?? '' });
  live.current = { permissions, now, store, customerId, signedOff: state.signedOff !== null, role: state.role ?? '' };

  useEffect(() => {
    saveState(store, customerId, state);
  }, [state, store, customerId]);

  const actions = useMemo<AppActions>(
    () => ({
      selectRole: (role) => dispatch({ type: 'selectRole', role }),
      signOut: () => dispatch({ type: 'signOut' }),
      reachStep: (step) => dispatch({ type: 'reach', step }),
      completeStep: (step) => dispatch({ type: 'completeStep', step }),
      decide: (decisionIds, option, groupId, value) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'decide', decisionIds, option, groupId, value, at: live.current.now().toISOString() });
      },
      askCustomer: (decisionIds, draft, groupId) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'ask', decisionIds, groupId, ...draft, at: live.current.now().toISOString() });
      },
      withdrawAsk: (decisionIds) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'unask', decisionIds });
      },
      undo: (decisionIds) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'undo', decisionIds });
      },
      setGuideOpen: (open) => dispatch({ type: 'setGuideOpen', open }),
      toggleSidebar: () => dispatch({ type: 'toggleSidebar' }),
      signOff: (invite, note) => {
        if (live.current.permissions.canSignOff) dispatch({ type: 'signOff', at: live.current.now().toISOString(), invite, note: note?.trim() || undefined });
      },
      answerQuickCheck: (items, answer) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'answerQuickCheck', items, answer });
      },
      saveView: (label, filter) => dispatch({ type: 'saveView', label, filter, at: live.current.now().toISOString() }),
      deleteView: (id) => dispatch({ type: 'deleteView', id }),
      setLanguage: (language) => dispatch({ type: 'setLanguage', language }),
      finishOnboarding: () => dispatch({ type: 'finishOnboarding' }),
      rateEase: (score) => {
        if (!Number.isInteger(score) || score < 1 || score > 10) return;
        dispatch({ type: 'rateEase', ease: { score, by: live.current.role ?? '', at: live.current.now().toISOString() } });
      },
      connectBank: (method, details) => {
        if (!live.current.permissions.canSignOff || live.current.signedOff) return;
        dispatch({ type: 'connectBank', connection: method === null ? null : { method, ...(details ?? {}), by: live.current.role ?? '', at: live.current.now().toISOString() } });
      },
      setHandoverCheck: (checks) => {
        if (!live.current.permissions.canSignOff || live.current.signedOff) return;
        dispatch({ type: 'setHandoverCheck', checks });
      },
      readFinding: (id, note) => {
        if (!live.current.permissions.canDecide || live.current.signedOff) return;
        dispatch({ type: 'readFinding', id, at: live.current.now().toISOString(), note: note?.trim() || undefined });
      },
      unreadFinding: (id) => {
        if (!live.current.permissions.canDecide || live.current.signedOff) return;
        dispatch({ type: 'unreadFinding', id });
      },
      connectMail: (mail) => {
        if (!live.current.permissions.canDecide) return;
        dispatch({ type: 'connectMail', mail: mail === null ? null : { ...mail, by: live.current.role, at: live.current.now().toISOString() } });
      },
      saveCompany: (company) => {
        if (!live.current.permissions.canDecide) return;
        dispatch({ type: 'saveCompany', company: { ...company, savedAt: live.current.now().toISOString() } });
      },
      saveRule: (rule) => {
        if (!live.current.permissions.canDecide) return;
        dispatch({ type: 'saveRule', rule: { ...rule, by: live.current.role, at: live.current.now().toISOString() } });
      },
      addRecords: (records) => {
        if (!live.current.permissions.canDecide) return;
        const at = live.current.now().toISOString();
        dispatch({ type: 'addRecords', records: records.map((r, i) => ({ ...r, id: `added-${Date.parse(at)}-${i}`, by: live.current.role, at })) });
      },
      removeAdded: (id) => {
        if (!live.current.permissions.canDecide) return;
        dispatch({ type: 'removeAdded', id });
      },
      removeRule: (description) => {
        if (!live.current.permissions.canDecide) return;
        dispatch({ type: 'removeRule', description });
      },
      reset: () => {
        clearState(live.current.store, live.current.customerId);
        dispatch({ type: 'reset' });
      },
    }),
    [],
  );

  const value = useMemo(() => ({ state, actions, permissions, customerId, now }), [state, actions, permissions, customerId, now]);
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

function useAppContext(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp and the like need an AppStateProvider above them.');
  return value;
}

/** The store: `state` (role, steps, decisions, guide, sign-off) and `actions`. */
export function useApp(): { state: AppState; actions: AppActions } {
  const { state, actions } = useAppContext();
  return { state, actions };
}

/** The app's clock: a test's clock, or the system's. */
export function useNow(): () => Date {
  return useAppContext().now;
}

/** Today, for words like "last quarter": the app's clock. */
export function useToday(): () => string {
  const { now } = useAppContext();
  return () => now().toISOString().slice(0, 10);
}

/** What the current role may do (the most restrictive set when no role is picked or the profile doesn't know it). */
export function usePermissions(): Permissions {
  return useAppContext().permissions;
}

/** The current role: its id (null before the welcome) and what it sees. */
export function useRole(): { role: string | null; view: RoleView } {
  const { state, permissions } = useAppContext();
  return { role: state.role, view: permissions.view };
}

export { initialState };
