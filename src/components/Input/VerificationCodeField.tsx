import React, { useRef, useCallback } from 'react';
import type { VerificationCodeFieldProps } from './Input.types';

const VerificationCodeField: React.FC<VerificationCodeFieldProps> = ({
  label,
  hintText,
  size = 'md',
  digits = 4,
  value = '',
  onChange,
  disabled = false,
  className = '',
}) => {
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  const handleInput = useCallback(
    (index: number, char: string) => {
      if (!/^\d?$/.test(char)) return;
      const arr = value.split('');
      arr[index] = char;
      const newValue = arr.join('').slice(0, digits);
      onChange?.(newValue);
      if (char && index < digits - 1) {
        inputRefs.current[index + 1]?.focus();
      }
    },
    [value, digits, onChange]
  );

  const handleKeyDown = useCallback(
    (index: number, e: React.KeyboardEvent) => {
      if (e.key === 'Backspace' && !value[index] && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    },
    [value]
  );

  const handlePaste = useCallback(
    (e: React.ClipboardEvent) => {
      e.preventDefault();
      const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, digits);
      onChange?.(pasted);
      const focusIndex = Math.min(pasted.length, digits - 1);
      inputRefs.current[focusIndex]?.focus();
    },
    [digits, onChange]
  );

  return (
    <div className={`ds-verification-field ${className}`.trim()}>
      {label && (
        <div className="ds-verification-field__label-wrapper">
          <label className="ds-verification-field__label">{label}</label>
        </div>
      )}

      <div className="ds-verification-field__inputs">
        {Array.from({ length: digits }).map((_, i) => (
          <input
            key={i}
            ref={(el) => { inputRefs.current[i] = el; }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={value[i] || ''}
            disabled={disabled}
            className={[
              'ds-mega-input',
              `ds-mega-input--${size}`,
              value[i] ? 'ds-mega-input--filled' : '',
              disabled ? 'ds-mega-input--disabled' : '',
            ]
              .filter(Boolean)
              .join(' ')}
            onChange={(e) => handleInput(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            onPaste={i === 0 ? handlePaste : undefined}
          />
        ))}
      </div>

      {hintText && <p className="ds-verification-field__hint">{hintText}</p>}
    </div>
  );
};

VerificationCodeField.displayName = 'VerificationCodeField';

export { VerificationCodeField };
export default VerificationCodeField;
