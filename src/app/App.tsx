import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { Books } from '../domain';
import { ProfileLanguage, ProfileProvider } from '../profile';
import { AppDataProvider } from './AppData';
import { AppStateProvider, useApp } from './AppState';
import { DEFAULT_CUSTOMER } from './config';
import { NavigationProvider, useNavigator } from './Navigation';
import { SCREENS } from './screens';
import { Shell } from './Shell';
import type { StorageLike } from './state';

export interface AppProps {
  /** The query string to read `?customer=<id>` from. Defaults to the page's. */
  search?: string;
  /** Where progress is kept. Defaults to localStorage. */
  storage?: StorageLike | null;
  /** Where the books come from. Defaults to the data adapter. Keep it stable between renders. */
  load?: () => Promise<Books>;
  now?: () => Date;
  defaultCustomer?: string;
}

/** Everything the app needs, in order: the customer's profile, the saved state, the address, the books. */
export function App({ search, storage, load, now, defaultCustomer = DEFAULT_CUSTOMER }: AppProps) {
  return (
    <ProfileProvider search={search} defaultCustomer={defaultCustomer}>
      <AppStateProvider storage={storage} now={now}>
        <ChosenLanguage>
          <StartAt>
            <AppDataProvider load={load}>
              <Screens />
            </AppDataProvider>
          </StartAt>
        </ChosenLanguage>
      </AppStateProvider>
    </ProfileProvider>
  );
}

/** The whole UI in the language the person picked in the company details (decision 146). */
function ChosenLanguage({ children }: { children: ReactNode }) {
  const { state } = useApp();
  return <ProfileLanguage language={state.language}>{children}</ProfileLanguage>;
}

/**
 * Where the app opens when the address names no screen: the welcome without a role, else home (decision 145),
 * the overview of the books, from which every step starts. The managing director's home is their overview.
 */
function StartAt({ children }: { children: ReactNode }) {
  const { state } = useApp();
  return <NavigationProvider defaultView={state.role === null ? 'welcome' : 'home'}>{children}</NavigationProvider>;
}

/** The welcome has no shell; every other screen does. Without a role, everything is the welcome. */
function Screens() {
  const { state } = useApp();
  const { view, go } = useNavigator();
  const noRole = state.role === null;

  useEffect(() => {
    if (noRole && view !== 'welcome') go('welcome', { replace: true });
  }, [noRole, view, go]);

  if (noRole || view === 'welcome') {
    const Welcome = SCREENS.welcome;
    return <Welcome />;
  }
  return <Shell />;
}
