import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Button } from '../Button';
import { Icon } from '../Icons';
import type { AskBoxProps } from './AskBox.types';

/** A text field with a send button and suggestion chips. Enter sends, Shift+Enter starts a new line. */
const AskBox = ({
  label,
  placeholder,
  sendLabel,
  onSend,
  suggestions = [],
  suggestionsLabel,
  suggestionMode = 'fill',
  defaultValue = '',
  className = '',
}: AskBoxProps) => {
  const fieldId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(defaultValue);
  const empty = value.trim() === '';

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setValue('');
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // isComposing: Enter confirms an IME candidate, it must not send.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      send(value);
    }
  };

  const onChip = (text: string) => {
    if (suggestionMode === 'send') {
      send(text);
    } else {
      setValue(text);
      fieldRef.current?.focus();
    }
  };

  return (
    <div className={['ds-askbox', className].filter(Boolean).join(' ')}>
      <div className="ds-askbox__field">
        <label htmlFor={fieldId} className="ds-askbox__label">
          {label}
        </label>
        <textarea
          id={fieldId}
          ref={fieldRef}
          className="ds-askbox__input"
          rows={2}
          value={value}
          placeholder={placeholder}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button
          hierarchy="primary"
          size="sm"
          iconOnly
          iconLeading={<Icon name="arrow-up" size={16} />}
          aria-label={sendLabel}
          disabled={empty}
          onClick={() => send(value)}
          className="ds-askbox__send"
        />
      </div>
      {suggestions.length > 0 && (
        <ul className="ds-askbox__chips" aria-label={suggestionsLabel}>
          {suggestions.map((s) => (
            <li key={s.key}>
              <button type="button" className="ds-askbox__chip" onClick={() => onChip(s.label)}>
                {s.label}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

AskBox.displayName = 'AskBox';

export { AskBox };
export default AskBox;
