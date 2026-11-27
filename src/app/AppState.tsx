import { createContext, useContext, useEffect, useMemo, useReducer, useRef } from 'react';
import type { ReactNode } from 'react';
import { getPermissions, useProfile } from '../profile';
import type { Permissions, RoleView } from '../profile';
import { browserStorage, clearState, initialState, loadState, reducer, saveState } from './state';
import type { AppState, QuickCheckAnswer, QuickCheckItem, StorageLike } from './state';

export interface AppActions {
  /** Stores the role the person is looking as. */
  selectRole: (role: string) => void;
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
  /** Collapses or expands the sidebar. `autoCollapsed`: the guide is open in a narrow window, so the sidebar is collapsed by itself and the choice lasts while the guide is open. */
  toggleSidebar: (autoCollapsed: boolean) => void;
  /** Signs the books off as the current role, inviting the given roles to the books (read-only, simulated). Does nothing without `canSignOff`, or when already signed. */
  signOff: (invite?: string[]) => void;
  /** Records (or, with null, takes back) the quick check's answer for these items. Does nothing without `canDecide`. */
  answerQuickCheck: (items: QuickCheckItem[], answer: QuickCheckAnswer | null) => void;
  /** Saves a view for the current role: the sentence and the filter (`filterToJson`). The same filter twice is one view. */
  saveView: (label: string, filter: string) => void;
  /** Removes one of the current role's saved views. */
  deleteView: (id: string) => void;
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
  const live = useRef({ permissions, now, store, customerId });
  live.current = { permissions, now, store, customerId };

  useEffect(() => {
    saveState(store, customerId, state);
  }, [state, store, customerId]);

  const actions = useMemo<AppActions>(
    () => ({
      selectRole: (role) => dispatch({ type: 'selectRole', role }),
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
      toggleSidebar: (autoCollapsed) => dispatch({ type: 'toggleSidebar', autoCollapsed }),
      signOff: (invite) => {
        if (live.current.permissions.canSignOff) dispatch({ type: 'signOff', at: live.current.now().toISOString(), invite });
      },
      answerQuickCheck: (items, answer) => {
        if (live.current.permissions.canDecide) dispatch({ type: 'answerQuickCheck', items, answer });
      },
      saveView: (label, filter) => dispatch({ type: 'saveView', label, filter, at: live.current.now().toISOString() }),
      deleteView: (id) => dispatch({ type: 'deleteView', id }),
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
