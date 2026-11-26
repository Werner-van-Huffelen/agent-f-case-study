import React, { useState } from 'react';
import type { NavAccountCardProps } from './Navigation.types';

const NavAccountCard: React.FC<NavAccountCardProps> = ({
  type = 'card',
  name,
  email,
  avatarSrc,
  avatarInitials,
  menuItems = [],
  onMenuItemClick,
  className = '',
}) => {
  const [open, setOpen] = useState(false);

  return (
    <div
      className={[
        'ds-nav-account',
        `ds-nav-account--${type}`,
        open ? 'ds-nav-account--open' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <button
        type="button"
        className="ds-nav-account__trigger"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
      >
        <div className="ds-nav-account__avatar">
          {avatarSrc ? (
            <img src={avatarSrc} alt={name} />
          ) : (
            <span className="ds-nav-account__initials">
              {avatarInitials || name.charAt(0)}
            </span>
          )}
        </div>
        <div className="ds-nav-account__info">
          <span className="ds-nav-account__name">{name}</span>
          <span className="ds-nav-account__email">{email}</span>
        </div>
        {type === 'card' && (
          <svg className="ds-nav-account__chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7.5 15L12.5 10L7.5 5" />
          </svg>
        )}
      </button>

      {open && menuItems.length > 0 && (
        <div className="ds-nav-account__menu">
          {menuItems.map((item) => (
            <button
              key={item.key}
              type="button"
              className="ds-nav-account__menu-item"
              onClick={() => {
                onMenuItemClick?.(item.key);
                setOpen(false);
              }}
            >
              <div className="ds-nav-account__menu-item-left">
                {item.icon && <span className="ds-nav-account__menu-item-icon">{item.icon}</span>}
                <span className="ds-nav-account__menu-item-label">{item.label}</span>
              </div>
              {item.shortcut && (
                <span className="ds-nav-account__menu-item-shortcut">{item.shortcut}</span>
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

NavAccountCard.displayName = 'NavAccountCard';
export { NavAccountCard };
