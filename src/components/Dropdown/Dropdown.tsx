import React, { useState, useRef, useEffect, useCallback } from 'react';
import type { DropdownProps, DropdownHeaderProps } from './Dropdown.types';

const DropdownHeader: React.FC<DropdownHeaderProps> = ({
  type = 'header',
  title,
  avatars,
  className = '',
}) => (
  <div
    className={[
      'ds-dropdown__header',
      `ds-dropdown__header--${type}`,
      className,
    ]
      .filter(Boolean)
      .join(' ')}
  >
    {type === 'header' && title && (
      <span className="ds-dropdown__header-title">{title}</span>
    )}
    {type === 'avatar-group' && avatars && (
      <div className="ds-dropdown__header-avatars">
        {avatars.map((av, i) => (
          <span key={i} className="ds-dropdown__header-avatar">
            {av}
          </span>
        ))}
      </div>
    )}
  </div>
);

const Dropdown: React.FC<DropdownProps> = ({
  triggerType = 'button',
  triggerLabel = 'Options',
  triggerIcon,
  avatar,
  items,
  header,
  onSelect,
  className = '',
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleToggle = useCallback(() => setIsOpen((p) => !p), []);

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
      className={`ds-dropdown ${isOpen ? 'ds-dropdown--open' : ''} ${className}`.trim()}
    >
      {/* Trigger */}
      {triggerType === 'button' && (
        <button
          type="button"
          className="ds-dropdown__trigger ds-dropdown__trigger--button"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-haspopup="menu"
        >
          <span>{triggerLabel}</span>
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 7.5L10 12.5L15 7.5" />
          </svg>
        </button>
      )}

      {triggerType === 'icon' && (
        <button
          type="button"
          className="ds-dropdown__trigger ds-dropdown__trigger--icon"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-haspopup="menu"
          aria-label="More options"
        >
          {triggerIcon || (
            <svg width="20" height="20" viewBox="0 0 20 20" fill="currentColor">
              <circle cx="10" cy="4" r="1.5" />
              <circle cx="10" cy="10" r="1.5" />
              <circle cx="10" cy="16" r="1.5" />
            </svg>
          )}
        </button>
      )}

      {triggerType === 'avatar' && (
        <button
          type="button"
          className="ds-dropdown__trigger ds-dropdown__trigger--avatar"
          onClick={handleToggle}
          aria-expanded={isOpen}
          aria-haspopup="menu"
        >
          {avatar}
        </button>
      )}

      {/* Menu */}
      {isOpen && (
        <div className="ds-dropdown__menu" role="menu">
          {header && <DropdownHeader {...header} />}
          <div className="ds-dropdown__menu-items">
            {items.map((item) => (
              <React.Fragment key={item.key}>
                {item.divider && <div className="ds-dropdown__divider" />}
                <div
                  role="menuitem"
                  className={[
                    'ds-dropdown-item',
                    item.disabled ? 'ds-dropdown-item--disabled' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => {
                    if (!item.disabled) {
                      onSelect?.(item.key);
                      setIsOpen(false);
                    }
                  }}
                >
                  <div className="ds-dropdown-item__left">
                    {item.icon && (
                      <span className="ds-dropdown-item__icon">{item.icon}</span>
                    )}
                    {item.checkbox !== undefined && (
                      <span
                        className={[
                          'ds-dropdown-item__checkbox',
                          item.checked ? 'ds-dropdown-item__checkbox--checked' : '',
                        ]
                          .filter(Boolean)
                          .join(' ')}
                      >
                        {item.checked && (
                          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                            <path d="M8.33 2.5L3.75 7.08 1.67 5" />
                          </svg>
                        )}
                      </span>
                    )}
                    <div className="ds-dropdown-item__text-group">
                      <span className="ds-dropdown-item__text">{item.label}</span>
                      {item.supportingText && (
                        <span className="ds-dropdown-item__supporting">
                          {item.supportingText}
                        </span>
                      )}
                    </div>
                  </div>
                  {item.shortcut && (
                    <span className="ds-dropdown-item__shortcut">{item.shortcut}</span>
                  )}
                </div>
              </React.Fragment>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

Dropdown.displayName = 'Dropdown';

export { Dropdown, DropdownHeader };
export default Dropdown;
