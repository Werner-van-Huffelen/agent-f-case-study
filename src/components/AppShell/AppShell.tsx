import { useId } from 'react';
import { Icon } from '../Icons';
import type { AppShellProps } from './AppShell.types';

/** The product frame: sidebar, top bar, content and an optional right-hand panel. Fills its container. */
const AppShell = ({
  sidebar,
  sidebarLabel,
  sidebarLandmark = true,
  sidebarCollapsed = false,
  panelPlacement = 'side',
  breadcrumb,
  search,
  actions,
  avatar,
  headerLabel,
  panel,
  panelLabel,
  skipLabel,
  children,
  className = '',
}: AppShellProps) => {
  const mainId = useId();
  const sidebarClass = ['ds-shell__sidebar', sidebarCollapsed ? 'ds-shell__sidebar--collapsed' : ''].filter(Boolean).join(' ');

  return (
    <div className={['ds-shell', className].filter(Boolean).join(' ')}>
      <a className="ds-shell__skip" href={`#${mainId}`}>
        {skipLabel}
      </a>
      {sidebarLandmark ? (
        <nav className={sidebarClass} aria-label={sidebarLabel}>
          {sidebar}
        </nav>
      ) : (
        <div className={sidebarClass}>{sidebar}</div>
      )}
      <div className="ds-shell__body">
        <header className="ds-shell__header" aria-label={headerLabel}>
          <div className="ds-shell__breadcrumb">{breadcrumb}</div>
          <div className="ds-shell__tools">
            {search && (
              <button type="button" className="ds-shell__search" onClick={search.onOpen}>
                <Icon name="search-lg" size={16} />
                <span className="ds-shell__search-label">{search.label}</span>
                {search.shortcut && <kbd className="ds-shell__search-shortcut">{search.shortcut}</kbd>}
              </button>
            )}
            {actions && <div className="ds-shell__actions">{actions}</div>}
            {avatar && <div className="ds-shell__avatar">{avatar}</div>}
          </div>
        </header>
        <div className={`ds-shell__columns ds-shell__columns--${panelPlacement}`}>
          <main id={mainId} className="ds-shell__main" tabIndex={-1}>
            {children}
          </main>
          {panel && (
            <aside className={`ds-shell__panel ds-shell__panel--${panelPlacement}`} aria-label={panelLabel}>
              {panel}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
};

AppShell.displayName = 'AppShell';

export { AppShell };
export default AppShell;
