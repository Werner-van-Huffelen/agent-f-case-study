import { useEffect, useId, useRef } from 'react';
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
  const mainRef = useRef<HTMLElement>(null);
  // The card fills the width; past a 1920px column the page centres inside it on white (decision 253).
  // The side padding grows with the card, and rows that bleed to the card's edge read the same value.
  useEffect(() => {
    const main = mainRef.current;
    if (!main || typeof ResizeObserver === 'undefined') return;
    const fit = () => main.style.setProperty('--ds-shell-pad', `${Math.max(PAD, (main.clientWidth - COLUMN) / 2 + PAD)}px`);
    const observer = new ResizeObserver(fit);
    observer.observe(main);
    fit();
    return () => observer.disconnect();
  }, []);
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
              ref={mainRef}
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

/** The page column's widest, side padding included, and the padding at any narrower width. */
const COLUMN = 1920;
const PAD = 32;

AppShell.displayName = 'AppShell';

export { AppShell };
export default AppShell;
