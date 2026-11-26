import { useEffect } from 'react';
import type { ReactNode } from 'react';
import type { Books } from '../domain';
import { ProfileProvider } from '../profile';
import { AppDataProvider } from './AppData';
import { AppStateProvider, useApp, usePermissions } from './AppState';
import { BreadcrumbSlotProvider } from './Breadcrumb';
import { DEFAULT_CUSTOMER } from './config';
import { NavigationProvider, useNavigator } from './Navigation';
import { SCREENS } from './screens';
import { Shell } from './Shell';
import type { StorageLike } from './state';
import { resumeView } from './views';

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
        <StartAt>
          <BreadcrumbSlotProvider>
            <AppDataProvider load={load}>
              <Screens />
            </AppDataProvider>
          </BreadcrumbSlotProvider>
        </StartAt>
      </AppStateProvider>
    </ProfileProvider>
  );
}

/** Opens where the person left off when the address names no screen: the welcome without a role, else the next step they have left. */
function StartAt({ children }: { children: ReactNode }) {
  const { state } = useApp();
  const { view } = usePermissions();
  return <NavigationProvider defaultView={state.role === null ? 'welcome' : resumeView(state.completed, view)}>{children}</NavigationProvider>;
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
