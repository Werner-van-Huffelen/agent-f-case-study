import React from 'react';
import type { BadgeProps } from './Badge.types';

const Badge: React.FC<BadgeProps> = ({
  children,
  size = 'sm',
  type = 'pill-color',
  color = 'gray',
  icon = 'none',
  iconElement,
  flag,
  avatar,
  onClose,
  className = '',
}) => {
  const isIconOnly = icon === 'only';

  return (
    <span
      className={[
        'ds-badge',
        `ds-badge--${size}`,
        `ds-badge--${type}`,
        `ds-badge--${color}`,
        isIconOnly ? 'ds-badge--icon-only' : '',
        icon === 'dot' ? 'ds-badge--has-dot' : '',
        icon === 'x-close' ? 'ds-badge--has-close' : '',
        icon === 'icon-leading' ? 'ds-badge--has-leading' : '',
        icon === 'icon-trailing' ? 'ds-badge--has-trailing' : '',
        icon === 'avatar' ? 'ds-badge--has-avatar' : '',
        icon === 'country' ? 'ds-badge--has-country' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {icon === 'dot' && <span className="ds-badge__dot" />}

      {icon === 'avatar' && avatar && (
        <span className="ds-badge__avatar">{avatar}</span>
      )}

      {icon === 'country' && flag && (
        <span className="ds-badge__flag">{flag}</span>
      )}

      {icon === 'icon-leading' && iconElement && (
        <span className="ds-badge__icon">{iconElement}</span>
      )}

      {icon === 'only' && iconElement && (
        <span className="ds-badge__icon">{iconElement}</span>
      )}

      {!isIconOnly && children && (
        <span className="ds-badge__text">{children}</span>
      )}

      {icon === 'icon-trailing' && iconElement && (
        <span className="ds-badge__icon">{iconElement}</span>
      )}

      {icon === 'x-close' && (
        <button
          type="button"
          className="ds-badge__close"
          onClick={onClose}
          aria-label="Remove"
        >
          <svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 3L3 9M3 3l6 6" />
          </svg>
        </button>
      )}
    </span>
  );
};

Badge.displayName = 'Badge';

export { Badge };
export default Badge;
