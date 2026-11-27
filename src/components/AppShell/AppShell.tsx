import { useId } from 'react';
import type { AppShellProps } from './AppShell.types';

/** The product frame: the sidebar on the canvas, and the content as one white card with an optional right-hand panel. No top bar: every page brings its own header. Fills its container. */
const AppShell = ({
  sidebar,
  sidebarLabel,
  sidebarLandmark = true,
  sidebarCollapsed = false,
  panelPlacement = 'side',
  panel,
  panelLabel,
  overlay,
  overlayOpen = false,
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
        <div className={`ds-shell__columns ds-shell__columns--${panelPlacement}`}>
          <div className="ds-shell__content">
            <main
              id={mainId}
              className={['ds-shell__main', overlay ? (overlayOpen ? 'ds-shell__main--overlay-open' : 'ds-shell__main--overlay') : ''].filter(Boolean).join(' ')}
              tabIndex={-1}
            >
              {children}
            </main>
            {overlay && <div className="ds-shell__overlay">{overlay}</div>}
          </div>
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
