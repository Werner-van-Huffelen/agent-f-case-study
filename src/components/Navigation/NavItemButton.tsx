import React from 'react';
import type { NavItemButtonProps } from './Navigation.types';

const NavItemButton: React.FC<NavItemButtonProps> = ({
  icon,
  size = 'md',
  current = false,
  onClick,
  'aria-label': ariaLabel,
  className = '',
}) => {
  return (
    <button
      type="button"
      className={[
        'ds-nav-btn',
        `ds-nav-btn--${size}`,
        current ? 'ds-nav-btn--current' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={onClick}
      aria-label={ariaLabel}
    >
      {icon}
    </button>
  );
};

NavItemButton.displayName = 'NavItemButton';
export { NavItemButton };
