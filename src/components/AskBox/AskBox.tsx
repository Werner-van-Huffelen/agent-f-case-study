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
  onChange,
  autoSuggest = [],
  autoSuggestLabel,
  onPick,
  hint = null,
  defaultValue = '',
  className = '',
  onAttach,
  attachLabel,
  accept,
}: AskBoxProps) => {
  const fieldId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [value, setValue] = useState(defaultValue);
  // The list of matches is open while the person types in the field; Esc closes it until the next keystroke.
  const [listOpen, setListOpen] = useState(true);
  const [active, setActive] = useState(-1);
  const empty = value.trim() === '';
  const showList = listOpen && autoSuggest.length > 0;

  const change = (text: string) => {
    setValue(text);
    setListOpen(true);
    setActive(-1);
    onChange?.(text);
  };

  const send = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    change('');
  };

  const pick = (key: string) => {
    onPick?.(key);
    change('');
    fieldRef.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (showList && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
      event.preventDefault();
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((now) => (now + step + autoSuggest.length) % autoSuggest.length);
      return;
    }
    // Esc leaves the list of matches and nothing else: the field and what was typed stay.
    if (event.key === 'Escape' && showList) {
      event.preventDefault();
      event.stopPropagation();
      event.nativeEvent.stopImmediatePropagation();
      setListOpen(false);
      setActive(-1);
      return;
    }
    // isComposing: Enter confirms an IME candidate, it must not send.
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (showList && active >= 0) pick(autoSuggest[active].key);
      else send(value);
    }
  };

  const onChip = (text: string) => {
    if (suggestionMode === 'send') {
      send(text);
    } else {
      change(text);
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
          // The matches are announced as the field's own list; the field stays a text box.
          aria-autocomplete={onPick ? 'list' : undefined}
          aria-controls={showList ? listId : undefined}
          aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
          onChange={(e) => change(e.target.value)}
          onFocus={() => setListOpen(true)}
          onKeyDown={onKeyDown}
        />
        {showList && (
          <ul id={listId} className="ds-askbox__options" role="listbox" aria-label={autoSuggestLabel}>
            {/* A hint beside matches heads the list, e.g. that nothing fits well and these are the closest. */}
            {hint && (
              <li className="ds-askbox__options-hint" role="presentation">
                {hint}
              </li>
            )}
            {autoSuggest.map((option, index) => (
              <li
                key={option.key}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? 'ds-askbox__option ds-askbox__option--active' : 'ds-askbox__option'}
                // The field keeps the focus while an option is chosen with the pointer.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(option.key)}
              >
                <span>{option.label}</span>
                {option.detail && <span className="ds-askbox__option-detail">{option.detail}</span>}
                {option.extra}
              </li>
            ))}
          </ul>
        )}
        {onAttach && (
          <>
            <input
              ref={fileRef}
              type="file"
              multiple
              accept={accept}
              className="ds-askbox__file"
              tabIndex={-1}
              aria-hidden="true"
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                if (files.length > 0) onAttach(files);
                e.target.value = '';
              }}
            />
            <Button
              hierarchy="secondary"
              size="sm"
              iconOnly
              iconLeading={<Icon name="paperclip" size={16} />}
              aria-label={attachLabel ?? 'Attach a file'}
              onClick={() => fileRef.current?.click()}
              className="ds-askbox__attach"
            />
          </>
        )}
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
      {hint && autoSuggest.length === 0 && (
        <p className="ds-askbox__hint" role="status">
          {hint}
        </p>
      )}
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
