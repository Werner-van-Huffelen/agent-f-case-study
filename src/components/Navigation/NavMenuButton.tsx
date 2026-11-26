import React from 'react';
import type { NavMenuButtonProps } from './Navigation.types';

const NavMenuButton: React.FC<NavMenuButtonProps> = ({
  opened = false,
  onClick,
  className = '',
}) => {
  return (
    <button
      type="button"
      className={[
        'ds-nav-menu-btn',
        opened ? 'ds-nav-menu-btn--opened' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      aria-label={opened ? 'Close menu' : 'Open menu'}
      aria-expanded={opened}
    >
      {opened ? (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M18 6L6 18M6 6l12 12" />
        </svg>
      ) : (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3 12h18M3 6h18M3 18h18" />
        </svg>
      )}
    </button>
  );
};

NavMenuButton.displayName = 'NavMenuButton';
export { NavMenuButton };
