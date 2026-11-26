import { forwardRef, useId } from 'react';
import type { InputFieldProps } from './Input.types';

const InputField = forwardRef<HTMLInputElement, InputFieldProps>(
  (
    {
      label,
      required = false,
      helpIcon,
      hintText,
      size = 'md',
      inputType = 'default',
      destructive = false,
      errorMessage,
      iconLeading,
      leadingText,
      trailingButtonLabel,
      onTrailingButtonClick,
      htmlType = 'text',
      className = '',
      disabled = false,
      id,
      ...props
    },
    ref
  ) => {
    // The label points at the input, so a screen reader names the field and a click on the label focuses it.
    const generatedId = useId();
    const inputId = id ?? generatedId;
    const showHint = destructive ? errorMessage : hintText;

    return (
      <div
        className={[
          'ds-input-field',
          `ds-input-field--${size}`,
          destructive ? 'ds-input-field--destructive' : '',
          disabled ? 'ds-input-field--disabled' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="ds-input-field__input-with-label">
          {label && (
            <div className="ds-input-field__label-wrapper">
              <label className="ds-input-field__label" htmlFor={inputId}>
                {label}
                {required && <span className="ds-input-field__required">*</span>}
              </label>
            </div>
          )}

          <div className="ds-input-field__input-row">
            {inputType === 'leading-text' && leadingText && (
              <div className="ds-input-field__addon ds-input-field__addon--leading">
                <span>{leadingText}</span>
              </div>
            )}

            <div
              className={[
                'ds-input-field__input',
                `ds-input-field__input--${size}`,
                inputType === 'leading-text' ? 'ds-input-field__input--with-leading-text' : '',
                inputType === 'trailing-button' ? 'ds-input-field__input--with-trailing-btn' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              <div className="ds-input-field__content">
                {iconLeading && (
                  <span className="ds-input-field__icon-leading">{iconLeading}</span>
                )}
                <input
                  ref={ref}
                  id={inputId}
                  type={htmlType}
                  disabled={disabled}
                  className="ds-input-field__native"
                  {...props}
                />
              </div>
              {helpIcon && !destructive && (
                <span className="ds-input-field__help-icon">{helpIcon}</span>
              )}
              {destructive && (
                <span className="ds-input-field__error-icon">
                  <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
                    <circle cx="8" cy="8" r="7" stroke="rgb(217,44,32)" strokeWidth="1.5" />
                    <path d="M8 5v3M8 10.5h.01" stroke="rgb(217,44,32)" strokeWidth="1.5" strokeLinecap="round" />
                  </svg>
                </span>
              )}
            </div>

            {inputType === 'trailing-button' && trailingButtonLabel && (
              <button
                type="button"
                className="ds-input-field__trailing-btn"
                onClick={onTrailingButtonClick}
                disabled={disabled}
              >
                {trailingButtonLabel}
              </button>
            )}
          </div>
        </div>

        {showHint && (
          <p
            className={[
              'ds-input-field__hint',
              destructive ? 'ds-input-field__hint--error' : '',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            {showHint}
          </p>
        )}
      </div>
    );
  }
);

InputField.displayName = 'InputField';

export { InputField };
export default InputField;
