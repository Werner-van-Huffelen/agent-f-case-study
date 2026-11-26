import React from 'react';
import type { TagProps } from './Tag.types';

const Tag: React.FC<TagProps> = ({
  children,
  size = 'sm',
  icon = 'none',
  action = 'text-only',
  checkbox = false,
  checked = false,
  onCheckedChange,
  count,
  flag,
  avatar,
  onClose,
  disabled = false,
  className = '',
  onClick,
}) => {
  return (
    <span
      className={[
        'ds-tag',
        `ds-tag--${size}`,
        action !== 'text-only' ? `ds-tag--action-${action}` : '',
        checkbox ? 'ds-tag--has-checkbox' : '',
        icon !== 'none' ? `ds-tag--icon-${icon}` : '',
        disabled ? 'ds-tag--disabled' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      onClick={onClick}
    >
      {checkbox && (
        <span
          className={[
            'ds-tag-checkbox',
            `ds-tag-checkbox--${size}`,
            checked ? 'ds-tag-checkbox--checked' : '',
            disabled ? 'ds-tag-checkbox--disabled' : '',
          ]
            .filter(Boolean)
            .join(' ')}
          role="checkbox"
          aria-checked={checked}
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            if (!disabled) onCheckedChange?.(!checked);
          }}
          onKeyDown={(e) => {
            if (e.key === ' ' || e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              if (!disabled) onCheckedChange?.(!checked);
            }
          }}
        >
          {checked && (
            <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M8.33 2.5L3.75 7.08 1.67 5" />
            </svg>
          )}
        </span>
      )}

      {icon === 'dot' && <span className="ds-tag__dot" />}

      {icon === 'avatar' && avatar && (
        <span className="ds-tag__avatar">{avatar}</span>
      )}

      {icon === 'country' && flag && (
        <span className="ds-tag__flag">{flag}</span>
      )}

      <span className="ds-tag__content">
        <span className="ds-tag__text">{children}</span>
      </span>

      {action === 'count' && (
        <span className={`ds-tag-count ds-tag-count--${size}`}>
          {count ?? 0}
        </span>
      )}

      {action === 'x-close' && (
        <button
          type="button"
          className={`ds-tag-close ds-tag-close--${size}`}
          onClick={(e) => {
            e.stopPropagation();
            onClose?.();
          }}
          aria-label="Remove"
          disabled={disabled}
        >
          <svg viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 3L3 9M3 3l6 6" />
          </svg>
        </button>
      )}
    </span>
  );
};

Tag.displayName = 'Tag';

export { Tag };
export default Tag;
