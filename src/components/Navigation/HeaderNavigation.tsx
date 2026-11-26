import React from 'react';
import type { HeaderNavigationProps } from './Navigation.types';
import { NavMenuButton } from './NavMenuButton';

const HeaderNavigation: React.FC<HeaderNavigationProps> = ({
  style = 'simple',
  open = false,
  onOpenChange,
  logo,
  items,
  currentKey,
  onItemClick,
  actions,
  className = '',
}) => {
  return (
    <header
      className={[
        'ds-header-nav',
        `ds-header-nav--${style}`,
        open ? 'ds-header-nav--open' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="ds-header-nav__container">
        <div className="ds-header-nav__left">
          {logo && <div className="ds-header-nav__logo">{logo}</div>}

          <nav className="ds-header-nav__links">
            {items.map((item) => {
              const Tag = item.href ? 'a' : 'button';
              const tagProps = item.href ? { href: item.href } : { type: 'button' as const };
              return (
                <Tag
                  key={item.key}
                  {...tagProps}
                  className={[
                    'ds-header-nav__link',
                    currentKey === item.key ? 'ds-header-nav__link--current' : '',
                  ].filter(Boolean).join(' ')}
                  onClick={() => onItemClick?.(item.key)}
                >
                  {item.icon && <span className="ds-header-nav__link-icon">{item.icon}</span>}
                  {item.label}
                </Tag>
              );
            })}
          </nav>
        </div>

        <div className="ds-header-nav__right">
          {actions}
          <NavMenuButton
            opened={open}
            onClick={() => onOpenChange?.(!open)}
            className="ds-header-nav__menu-btn"
          />
        </div>
      </div>

      {/* Mobile expanded menu */}
      {open && (
        <div className="ds-header-nav__mobile-menu">
          <nav className="ds-header-nav__mobile-links">
            {items.map((item) => {
              const Tag = item.href ? 'a' : 'button';
              const tagProps = item.href ? { href: item.href } : { type: 'button' as const };
              return (
                <Tag
                  key={item.key}
                  {...tagProps}
                  className="ds-header-nav__mobile-link"
                  onClick={() => onItemClick?.(item.key)}
                >
                  {item.icon && <span className="ds-header-nav__mobile-link-icon">{item.icon}</span>}
                  {item.label}
                </Tag>
              );
            })}
          </nav>
          {actions && <div className="ds-header-nav__mobile-actions">{actions}</div>}
        </div>
      )}
    </header>
  );
};

HeaderNavigation.displayName = 'HeaderNavigation';
export { HeaderNavigation };
export default HeaderNavigation;
