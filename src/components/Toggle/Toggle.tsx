import React, { useCallback } from 'react';
import type { ToggleProps } from './Toggle.types';

const Toggle: React.FC<ToggleProps> = ({
  pressed = false,
  onPressedChange,
  size = 'md',
  type = 'default',
  label,
  supportingText,
  disabled = false,
  className = '',
}) => {
  const handleToggle = useCallback(() => {
    if (!disabled) onPressedChange?.(!pressed);
  }, [disabled, pressed, onPressedChange]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        handleToggle();
      }
    },
    [handleToggle]
  );

  const hasText = label || supportingText;

  return (
    <div
      className={[
        'ds-toggle',
        hasText ? 'ds-toggle--with-text' : '',
        hasText && size === 'sm' ? 'ds-toggle--gap-sm' : '',
        hasText && size === 'md' ? 'ds-toggle--gap-md' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <span
        role="switch"
        aria-checked={pressed}
        aria-label={label || 'Toggle'}
        tabIndex={disabled ? -1 : 0}
        className={[
          'ds-toggle__track',
          `ds-toggle__track--${type}`,
          `ds-toggle__track--${size}`,
          pressed ? 'ds-toggle__track--pressed' : '',
          disabled ? 'ds-toggle__track--disabled' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        onClick={handleToggle}
        onKeyDown={handleKeyDown}
      >
        <span className="ds-toggle__knob" />
      </span>

      {hasText && (
        <div className="ds-toggle__text">
          {label && <span className="ds-toggle__label">{label}</span>}
          {supportingText && (
            <span className="ds-toggle__supporting">{supportingText}</span>
          )}
        </div>
      )}
    </div>
  );
};

Toggle.displayName = 'Toggle';

export { Toggle };
export default Toggle;
