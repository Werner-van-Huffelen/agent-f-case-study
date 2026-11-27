import { render } from '@testing-library/react';
import { AppDataProvider } from '../../../src/app/AppData';
import { AppStateProvider } from '../../../src/app/AppState';
import { NavigationProvider, useNavigator } from '../../../src/app/Navigation';
import { DecisionsScreen } from '../../../src/screens/decisions';
import { ProfileProvider, createTranslator, loadProfile } from '../../../src/profile';
import type { Params } from '../../../src/profile';
import { storageKey } from '../../../src/app/state';
import type { AppState } from '../../../src/app/state';
import type { Books } from '../../../src/domain';
import { fakeStorage, loadBooksOnce, savedAs } from '../../app/helpers';

export const CUSTOMER = 'nordlicht';

/** The copy of the customer, so a test says "the text of this key" and not the words themselves. */
export const copy = (key: string, params?: Params, customer = CUSTOMER): string => createTranslator(loadProfile(customer), { dev: false }).t(key, params);

export const goTo = (hash: string) => window.history.replaceState(null, '', hash || window.location.pathname);

export const saved = (storage: ReturnType<typeof fakeStorage>, customer = CUSTOMER): AppState => JSON.parse(storage.data[storageKey(customer)]);

/** What the tests can read of where the screen has navigated to. */
function Where() {
  const { view, groupId, panel } = useNavigator();
  return <output data-testid="where">{`${view}|${groupId ?? ''}|${panel?.type === 'lineage' ? `${panel.target.kind}:${panel.target.id}` : ''}`}</output>;
}

export const FIXED_NOW = new Date('2026-11-26T10:00:00.000Z');
export const SIGNED_OFF = { by: 'finance_lead', at: '2026-11-26T09:00:00.000Z' };

interface Options {
  role?: string;
  customer?: string;
  state?: Partial<AppState>;
  hash?: string;
  storage?: ReturnType<typeof fakeStorage>;
  load?: () => Promise<Books>;
}

/** The decisions screen with the real books, the profile, the store and the navigator, but no shell around it. */
export function renderDecisions({ role = 'finance_lead', customer = CUSTOMER, state = {}, hash = '#/decisions', storage, load = loadBooksOnce }: Options = {}) {
  goTo(hash);
  // The tax advisor sees the report only once the books are signed off, so a test that wants it doesn't have to say so; `signedOff: null` asks for the books before sign-off.
  const signedOff = role === 'tax_advisor' && !('signedOff' in state) ? { signedOff: SIGNED_OFF } : {};
  const store = storage ?? savedAs(customer, { role, completed: [0, 1, 2], ...signedOff, ...state });
  const view = render(
    <ProfileProvider search={customer === CUSTOMER ? '' : `?customer=${customer}`} defaultCustomer={CUSTOMER}>
      <AppStateProvider storage={store} now={() => FIXED_NOW}>
        <NavigationProvider defaultView="decisions">
          <AppDataProvider load={load}>
            <DecisionsScreen />
            <Where />
          </AppDataProvider>
        </NavigationProvider>
      </AppStateProvider>
    </ProfileProvider>,
  );
  return { ...view, storage: store };
}

/** Where the screen has navigated to: `view|group id|lineage target`. */
export const where = (container: HTMLElement): string => container.querySelector('[data-testid="where"]')!.textContent ?? '';

export const groupHash = (groupId: string): string => `#/decisions/${encodeURIComponent(groupId)}`;
