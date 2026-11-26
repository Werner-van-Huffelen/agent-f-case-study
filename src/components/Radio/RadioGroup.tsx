import React from 'react';
import type { RadioGroupProps, RadioGroupItemProps } from './Radio.types';

const RadioGroupItem: React.FC<RadioGroupItemProps> = ({
  item,
  name,
  size,
  type,
  selected,
  disabled,
  onSelect,
}) => {
  const isCard = type === 'icon-card';
  const showRadio = type === 'radio-button';
  const showCheckbox = type === 'checkbox';
  const showIcon = type === 'icon-simple' || type === 'icon-card';
  const showAvatar = type === 'avatar';
  const showPayment = type === 'payment-icon';

  return (
    <label
      className={[
        'ds-radio-item',
        `ds-radio-item--${size}`,
        `ds-radio-item--${type}`,
        selected ? 'ds-radio-item--selected' : '',
        disabled ? 'ds-radio-item--disabled' : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        type="radio"
        name={name}
        value={item.value}
        checked={selected}
        disabled={disabled}
        onChange={onSelect}
        className="ds-radio-item__native"
      />

      {isCard && (showIcon || showPayment) && (
        <div className="ds-radio-item__card-header">
          {showIcon && item.icon && (
            <span className="ds-radio-item__featured-icon">{item.icon}</span>
          )}
          {showPayment && item.paymentIcon && (
            <span className="ds-radio-item__payment-icon">{item.paymentIcon}</span>
          )}
        </div>
      )}

      <div className="ds-radio-item__content">
        {showRadio && (
          <span className="ds-radio-indicator">
            {selected && <span className="ds-radio-indicator__dot" />}
          </span>
        )}

        {showCheckbox && (
          <span className={`ds-checkbox-indicator ${selected ? 'ds-checkbox-indicator--checked' : ''}`}>
            {selected && (
              <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M8.33 2.5L3.75 7.08 1.67 5" />
              </svg>
            )}
          </span>
        )}

        {!isCard && showIcon && item.icon && (
          <span className="ds-radio-item__icon">{item.icon}</span>
        )}

        {showAvatar && item.avatar && (
          <span className="ds-radio-item__avatar">{item.avatar}</span>
        )}

        <div className="ds-radio-item__text-group">
          <div className="ds-radio-item__label-row">
            <span className="ds-radio-item__label">{item.label}</span>
            {item.subtext && (
              <span className="ds-radio-item__subtext">{item.subtext}</span>
            )}
            {item.badge && (
              <span className="ds-radio-item__badge">{item.badge}</span>
            )}
          </div>
          {item.description && (
            <span className="ds-radio-item__description">{item.description}</span>
          )}
        </div>
      </div>
    </label>
  );
};

const RadioGroup: React.FC<RadioGroupProps> = ({
  name,
  size = 'sm',
  type = 'radio-button',
  items,
  value,
  onChange,
  className = '',
}) => {
  return (
    <div
      className={[
        'ds-radio-group',
        `ds-radio-group--${size}`,
        `ds-radio-group--${type}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      role="radiogroup"
    >
      {items.map((item) => (
        <RadioGroupItem
          key={item.value}
          item={item}
          name={name}
          size={size}
          type={type}
          selected={value === item.value}
          disabled={item.disabled ?? false}
          onSelect={() => onChange?.(item.value)}
        />
      ))}
    </div>
  );
};

RadioGroup.displayName = 'RadioGroup';

export { RadioGroup };
export default RadioGroup;
