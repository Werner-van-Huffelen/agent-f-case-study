import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { SelectProps } from './Dropdown.types';
import { Icon } from '../Icons';

const Select: React.FC<SelectProps> = ({
  label,
  required = false,
  helpIcon,
  hintText,
  placeholder = 'Select...',
  size = 'md',
  type = 'default',
  leadingIcon,
  options,
  value,
  onChange,
  menuItemType = 'default',
  showSupportingText = true,
  disabled = false,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selected = options.find((o) => o.key === value);

  const handleToggle = useCallback(() => {
    if (!disabled) setIsOpen((prev) => !prev);
  }, [disabled]);

  const handleSelect = useCallback(
    (key: string) => {
      onChange?.(key);
      setIsOpen(false);
    },
    [onChange]
  );

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  return (
    <div
      ref={containerRef}
      className={[
        'ds-select',
        `ds-select--${size}`,
        isOpen ? 'ds-select--open' : '',
        disabled ? 'ds-select--disabled' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {label && (
        <div className="ds-select__label-wrapper">
          <label className="ds-select__label">
            {label}
            {required && <span className="ds-select__required">*</span>}
          </label>
          {helpIcon && <span className="ds-select__help-icon">{helpIcon}</span>}
        </div>
      )}

      <button
        type="button"
        className={[
          'ds-select__trigger',
          `ds-select__trigger--${size}`,
          isOpen ? 'ds-select__trigger--focused' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={handleToggle}
        disabled={disabled}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <span className="ds-select__trigger-content">
          {type === 'icon-leading' && leadingIcon && (
            <span className="ds-select__trigger-icon">{leadingIcon}</span>
          )}
          {type === 'avatar-leading' && selected?.avatar && (
            <span className="ds-select__trigger-avatar">{selected.avatar}</span>
          )}
          {type === 'dot-leading' && selected?.dotColor && (
            <span
              className="ds-select__trigger-dot"
              style={{ backgroundColor: selected.dotColor }}
            />
          )}
          <span
            className={
              selected
                ? 'ds-select__trigger-text'
                : 'ds-select__trigger-placeholder'
            }
          >
            {selected?.label || placeholder}
          </span>
        </span>
        <span className={`ds-select__chevron ${isOpen ? 'ds-select__chevron--up' : ''}`}>
          <Icon name="chevron-down" size={16} />
        </span>
      </button>

      {isOpen && (
        <div className="ds-select__menu" role="listbox">
          <div className="ds-select__menu-items">
            {options.map((option) => {
              const isSelected = option.key === value;
              return (
                <div
                  key={option.key}
                  role="option"
                  aria-selected={isSelected}
                  className={[
                    'ds-select-item',
                    `ds-select-item--${size}`,
                    isSelected ? 'ds-select-item--selected' : '',
                    option.disabled ? 'ds-select-item--disabled' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => !option.disabled && handleSelect(option.key)}
                >
                  <div className="ds-select-item__content">
                    {menuItemType === 'icon-leading' && option.icon && (
                      <span className="ds-select-item__icon">{option.icon}</span>
                    )}
                    {menuItemType === 'avatar-leading' && option.avatar && (
                      <span className="ds-select-item__avatar">{option.avatar}</span>
                    )}
                    {menuItemType === 'dot-leading' && option.dotColor && (
                      <span
                        className="ds-select-item__dot"
                        style={{ backgroundColor: option.dotColor }}
                      />
                    )}
                    <div className="ds-select-item__text-group">
                      <span className="ds-select-item__text">{option.label}</span>
                      {showSupportingText && option.supportingText && (
                        <span className="ds-select-item__supporting">
                          {option.supportingText}
                        </span>
                      )}
                    </div>
                  </div>
                  {isSelected && (
                    <span className="ds-select-item__check">
                      <Icon name="check" size={16} />
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {hintText && <p className="ds-select__hint">{hintText}</p>}
    </div>
  );
};

Select.displayName = 'Select';

export { Select };
export default Select;
