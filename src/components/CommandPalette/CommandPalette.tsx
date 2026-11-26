import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Icon } from '../Icons';
import { Tabs } from '../Tabs';
import { useDialogBehavior } from '../_shared/useDialogBehavior';
import type { CommandPaletteProps } from './CommandPalette.types';

/** Calls `onToggle` on ⌘K / Ctrl+K. Use it where the palette's `open` state lives. */
export function useCommandPaletteShortcut(onToggle: () => void) {
  const ref = useRef(onToggle);
  useEffect(() => {
    ref.current = onToggle;
  });
  useEffect(() => {
    const handler = (e: globalThis.KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ref.current();
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);
}

const CommandPalette = ({
  open,
  onClose,
  title,
  query,
  onQueryChange,
  placeholder,
  tabs,
  groups,
  onSelect,
  emptyText,
  hints,
  className = '',
}: CommandPaletteProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [active, setActive] = useState(0);
  useDialogBehavior({ open, onClose, containerRef: ref, trapFocus: true });

  const flat = groups.flatMap((g) => g.items);
  const count = flat.length;
  const current = count ? Math.min(active, count - 1) : -1;
  const optionId = (key: string) => `${id}-opt-${key}`;

  useEffect(() => {
    if (open) setActive(0);
  }, [open, query, count]);

  useEffect(() => {
    if (current >= 0) document.getElementById(optionId(flat[current].key))?.scrollIntoView?.({ block: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current]);

  if (!open) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    if (!count) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((current + 1) % count);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((current - 1 + count) % count);
    } else if (e.key === 'Enter' && current >= 0 && e.target instanceof HTMLInputElement) {
      e.preventDefault();
      onSelect(flat[current]);
    }
  };

  return (
    <div
      className="ds-command__backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={['ds-command', className].filter(Boolean).join(' ')}
        onKeyDown={onKeyDown}
      >
        <div className="ds-command__search">
          <Icon name="search-lg" size={20} className="ds-command__search-icon" />
          <input
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={`${id}-list`}
            aria-activedescendant={current >= 0 ? optionId(flat[current].key) : undefined}
            aria-autocomplete="list"
            aria-label={placeholder}
            className="ds-command__input"
            placeholder={placeholder}
            value={query}
            onChange={(e) => onQueryChange(e.target.value)}
            data-autofocus
          />
        </div>
        {tabs && (
          <div className="ds-command__tabs">
            <Tabs {...tabs} />
          </div>
        )}
        <div id={`${id}-list`} role="listbox" aria-label={title} className="ds-command__results">
          {count === 0 && <p className="ds-command__empty">{emptyText}</p>}
          {groups.map((group) =>
            group.items.length === 0 ? null : (
              <div key={group.key} role="group" aria-labelledby={`${id}-g-${group.key}`} className="ds-command__group">
                <div id={`${id}-g-${group.key}`} className="ds-command__heading">
                  {group.heading}
                </div>
                {group.items.map((item) => {
                  const selected = flat[current]?.key === item.key;
                  return (
                    <div
                      key={item.key}
                      id={optionId(item.key)}
                      role="option"
                      aria-selected={selected}
                      className={['ds-command__item', selected ? 'ds-command__item--active' : ''].filter(Boolean).join(' ')}
                      onMouseMove={() => setActive(flat.findIndex((f) => f.key === item.key))}
                      onClick={() => onSelect(item)}
                    >
                      {item.icon && <span className="ds-command__item-icon">{item.icon}</span>}
                      <span className="ds-command__item-text">
                        <span className="ds-command__item-label">{item.label}</span>
                        {item.description && <span className="ds-command__item-description">{item.description}</span>}
                      </span>
                      {item.meta && <span className="ds-command__item-meta">{item.meta}</span>}
                    </div>
                  );
                })}
              </div>
            ),
          )}
        </div>
        <div className="ds-command__footer">
          {hints.map((hint) => (
            <span key={hint.keys} className="ds-command__hint">
              <kbd className="ds-command__key">{hint.keys}</kbd>
              {hint.label}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
};

CommandPalette.displayName = 'CommandPalette';

export { CommandPalette };
export default CommandPalette;
