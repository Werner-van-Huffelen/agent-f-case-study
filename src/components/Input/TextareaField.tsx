import { forwardRef, useId } from 'react';
import type { TextareaFieldProps } from './Input.types';

const TextareaField = forwardRef<HTMLTextAreaElement, TextareaFieldProps>(
  (
    {
      label,
      required = false,
      helpIcon,
      hintText,
      type = 'default',
      destructive = false,
      errorMessage,
      resizable = true,
      className = '',
      disabled = false,
      id,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const textareaId = id ?? generatedId;
    const showHint = destructive ? errorMessage : hintText;

    return (
      <div
        className={[
          'ds-textarea-field',
          destructive ? 'ds-textarea-field--destructive' : '',
          disabled ? 'ds-textarea-field--disabled' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="ds-textarea-field__input-with-label">
          {label && (
            <div className="ds-textarea-field__label-wrapper">
              <label className="ds-textarea-field__label" htmlFor={textareaId}>
                {label}
                {required && <span className="ds-textarea-field__required">*</span>}
              </label>
              {helpIcon && <span className="ds-textarea-field__help-icon">{helpIcon}</span>}
            </div>
          )}

          <div
            className={[
              'ds-textarea-field__input',
              resizable ? '' : 'ds-textarea-field__input--no-resize',
            ]
              .filter(Boolean)
              .join(' ')}
          >
            <textarea
              ref={ref}
              id={textareaId}
              disabled={disabled}
              className="ds-textarea-field__native"
              {...props}
            />
          </div>
        </div>

        {showHint && (
          <p
            className={[
              'ds-textarea-field__hint',
              destructive ? 'ds-textarea-field__hint--error' : '',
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

TextareaField.displayName = 'TextareaField';

export { TextareaField };
export default TextareaField;
