import { useId, useRef } from 'react';
import type { KeyboardEvent } from 'react';
import type { TabsProps } from './Tabs.types';

const Tabs = ({ items, value, onChange, ariaLabel, id, panelId, className = '' }: TabsProps) => {
  const autoId = useId();
  const base = id ?? autoId;
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});
  const enabled = items.filter((i) => !i.disabled);
  // If `value` matches no enabled tab, the first enabled tab stays reachable with Tab.
  const tabStop = enabled.some((i) => i.key === value) ? value : enabled[0]?.key;

  const move = (e: KeyboardEvent, current: string) => {
    const idx = enabled.findIndex((i) => i.key === current);
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % enabled.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + enabled.length) % enabled.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = enabled.length - 1;
    else return;
    e.preventDefault();
    const target = enabled[next];
    onChange(target.key);
    refs.current[target.key]?.focus();
  };

  return (
    <div role="tablist" aria-label={ariaLabel} className={['ds-tabs', className].filter(Boolean).join(' ')}>
      {items.map((item) => {
        const selected = item.key === value;
        return (
          <button
            key={item.key}
            ref={(el) => {
              refs.current[item.key] = el;
            }}
            type="button"
            role="tab"
            id={`${base}-tab-${item.key}`}
            aria-selected={selected}
            aria-controls={panelId ? panelId(item.key) : undefined}
            tabIndex={item.key === tabStop ? 0 : -1}
            disabled={item.disabled}
            className={['ds-tabs__tab', selected ? 'ds-tabs__tab--selected' : ''].filter(Boolean).join(' ')}
            onClick={() => onChange(item.key)}
            onKeyDown={(e) => move(e, item.key)}
          >
            <span className="ds-tabs__label">{item.label}</span>
            {item.count !== undefined && <span className="ds-tabs__count">{item.count}</span>}
          </button>
        );
      })}
    </div>
  );
};

Tabs.displayName = 'Tabs';

export { Tabs };
export default Tabs;
