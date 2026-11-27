import React, { useState } from 'react';
import type { NavDropdownProps } from './Navigation.types';
import { NavItemBase } from './NavItemBase';

const NavDropdown: React.FC<NavDropdownProps> = ({
  item,
  current = false,
  defaultOpen = false,
  onClick,
  className = '',
}) => {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div
      className={[
        'ds-nav-dropdown',
        open ? 'ds-nav-dropdown--open' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className={[
          'ds-nav-item',
          current ? 'ds-nav-item--current' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="ds-nav-item__content">
          <div className="ds-nav-item__text-and-icon">
            {item.icon && <span className="ds-nav-item__icon">{item.icon}</span>}
            <span className="ds-nav-item__label">{item.label}</span>
          </div>
          {item.badge !== undefined && (
            <span className={['ds-nav-item__badge', item.badgeTone ? `ds-nav-item__badge--${item.badgeTone}` : ''].filter(Boolean).join(' ')}>{item.badge}</span>
          )}
          <svg
            className={`ds-nav-item__chevron ${open ? 'ds-nav-item__chevron--up' : ''}`}
            width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor"
            strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round"
          >
            <path d="M5 7.5L10 12.5L15 7.5" />
          </svg>
        </div>
      </button>

      {open && item.children && (
        <div className="ds-nav-dropdown__menu">
          {item.children.map((child) => (
            <NavItemBase
              key={child.key}
              item={child}
              indented
              showIcon={false}
              onClick={onClick}
            />
          ))}
        </div>
      )}
    </div>
  );
};

NavDropdown.displayName = 'NavDropdown';
export { NavDropdown };
