import React from 'react';
import type { NavItemBaseProps } from './Navigation.types';

const NavItemBase: React.FC<NavItemBaseProps> = ({
  item,
  current = false,
  showIcon = true,
  showBadge = true,
  showDot = false,
  showChevron = false,
  indented = false,
  onClick,
  className = '',
}) => {
  const Tag = item.href ? 'a' : 'button';
  const tagProps = item.href ? { href: item.href } : { type: 'button' as const };

  return (
    <Tag
      {...tagProps}
      className={[
        'ds-nav-item',
        current ? 'ds-nav-item--current' : '',
        indented ? 'ds-nav-item--indented' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      onClick={() => onClick?.(item.key)}
      aria-current={current ? 'page' : undefined}
    >
      <div className="ds-nav-item__content">
        <div className="ds-nav-item__text-and-icon">
          {showDot && item.dot && <span className="ds-nav-item__dot" />}
          {showIcon && item.icon && (
            <span className="ds-nav-item__icon">{item.icon}</span>
          )}
          <span className="ds-nav-item__label">{item.label}</span>
        </div>
        {showBadge && item.badge !== undefined && (
          <span className="ds-nav-item__badge">{item.badge}</span>
        )}
        {showChevron && (
          <svg className="ds-nav-item__chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 7.5L10 12.5L15 7.5" />
          </svg>
        )}
      </div>
    </Tag>
  );
};

NavItemBase.displayName = 'NavItemBase';
export { NavItemBase };
