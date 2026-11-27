import React from 'react';
import type { NavItemBaseProps } from './Navigation.types';
import { Tooltip } from '../Tooltip';

const NavItemBase: React.FC<NavItemBaseProps> = ({
  item,
  current = false,
  showIcon = true,
  showBadge = true,
  showDot = false,
  showChevron = false,
  indented = false,
  collapsed = false,
  onClick,
  className = '',
}) => {
  const Tag = item.href ? 'a' : 'button';
  const tagProps = item.href ? { href: item.href } : { type: 'button' as const };

  if (collapsed) {
    const count = item.compactBadge;
    const hasDot = count === undefined && item.badge !== undefined;
    return (
      <Tooltip content={item.label} placement="right" className="ds-nav-item__tooltip">
        <Tag
          {...tagProps}
          className={['ds-nav-item', 'ds-nav-item--rail', current ? 'ds-nav-item--current' : '', className].filter(Boolean).join(' ')}
          onClick={() => onClick?.(item.key)}
          aria-current={current ? 'page' : undefined}
          aria-label={item.badge !== undefined ? `${item.label}, ${item.badge}` : item.label}
        >
          <div className="ds-nav-item__content">
            <span className="ds-nav-item__icon" aria-hidden="true">{item.icon}</span>
            {count !== undefined && count !== 0 && count !== '' && <span className={['ds-nav-item__rail-badge', item.badgeTone ? `ds-nav-item__rail-badge--${item.badgeTone}` : ''].filter(Boolean).join(' ')} aria-hidden="true">{count}</span>}
            {hasDot && <span className="ds-nav-item__rail-dot" aria-hidden="true" />}
          </div>
        </Tag>
      </Tooltip>
    );
  }

  const main = (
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
          <span className={['ds-nav-item__badge', item.badgeTone ? `ds-nav-item__badge--${item.badgeTone}` : ''].filter(Boolean).join(' ')}>{item.badge}</span>
        )}
        {showChevron && (
          <svg className="ds-nav-item__chevron" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 7.5L10 12.5L15 7.5" />
          </svg>
        )}
      </div>
    </Tag>
  );

  if (!item.action) return main;
  return (
    <div className="ds-nav-item-row">
      {main}
      <button type="button" className="ds-nav-item__action" aria-label={item.action.label} onClick={item.action.onPress}>
        {item.action.icon}
      </button>
    </div>
  );
};

NavItemBase.displayName = 'NavItemBase';
export { NavItemBase };
