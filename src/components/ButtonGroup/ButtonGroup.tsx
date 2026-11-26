import React from 'react';
import type { ButtonGroupProps } from './ButtonGroup.types';

const ButtonGroup: React.FC<ButtonGroupProps> = ({
  items,
  value,
  onChange,
  icon = 'none',
  variant = 'default',
  className = '',
}) => {
  return (
    <div
      className={[
        'ds-btn-group',
        variant !== 'default' ? `ds-btn-group--${variant}` : '',
        className,
      ].filter(Boolean).join(' ')}
      role="group"
    >
      {items.map((item, index) => {
        const isCurrent = value === item.key;
        const isDisabled = item.disabled ?? false;
        const showDot = icon === 'dot' || item.dot;
        const showIcon = icon === 'leading' || icon === 'only';
        const iconOnly = icon === 'only';

        return (
          <button
            key={item.key}
            type="button"
            role="radio"
            aria-checked={isCurrent}
            aria-label={iconOnly ? item.label : undefined}
            disabled={isDisabled}
            className={[
              'ds-btn-group__item',
              isCurrent ? 'ds-btn-group__item--current' : '',
              isDisabled ? 'ds-btn-group__item--disabled' : '',
              iconOnly ? 'ds-btn-group__item--icon-only' : '',
              showDot ? 'ds-btn-group__item--dot' : '',
              showIcon && !iconOnly ? 'ds-btn-group__item--leading' : '',
              index === 0 ? 'ds-btn-group__item--first' : '',
              index === items.length - 1 ? 'ds-btn-group__item--last' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onClick={() => !isDisabled && onChange?.(item.key)}
          >
            {showDot && (
              <span className="ds-btn-group__dot" />
            )}

            {showIcon && item.icon && (
              <span className="ds-btn-group__icon">
                {item.icon}
              </span>
            )}

            {!iconOnly && item.label && (
              <span className="ds-btn-group__label">{item.label}</span>
            )}
          </button>
        );
      })}
    </div>
  );
};

ButtonGroup.displayName = 'ButtonGroup';

export { ButtonGroup };
export default ButtonGroup;
