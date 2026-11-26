import { useEffect, useRef } from 'react';
import type { CheckboxProps } from './Checkbox.types';

const Checkbox = ({
  checked = false,
  indeterminate = false,
  onCheckedChange,
  size = 'md',
  label,
  supportingText,
  ariaLabel,
  disabled = false,
  className = '',
}: CheckboxProps) => {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  const on = checked || indeterminate;

  return (
    <label
      className={[
        'ds-checkbox',
        `ds-checkbox--${size}`,
        disabled ? 'ds-checkbox--disabled' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <input
        ref={inputRef}
        type="checkbox"
        className="ds-checkbox__input"
        checked={checked}
        disabled={disabled}
        aria-label={label ? undefined : ariaLabel}
        onChange={(e) => onCheckedChange?.(e.target.checked)}
      />
      <span className={['ds-checkbox__box', on ? 'ds-checkbox__box--on' : ''].filter(Boolean).join(' ')} aria-hidden="true">
        {indeterminate ? (
          <svg viewBox="0 0 12 12" className="ds-checkbox__mark"><path d="M2.5 6h7" /></svg>
        ) : checked ? (
          <svg viewBox="0 0 12 12" className="ds-checkbox__mark"><path d="M2.5 6.5l2.5 2.5 4.5-5" /></svg>
        ) : null}
      </span>
      {(label || supportingText) && (
        <span className="ds-checkbox__text">
          {label && <span className="ds-checkbox__label">{label}</span>}
          {supportingText && <span className="ds-checkbox__supporting">{supportingText}</span>}
        </span>
      )}
    </label>
  );
};

Checkbox.displayName = 'Checkbox';

export { Checkbox };
export default Checkbox;
