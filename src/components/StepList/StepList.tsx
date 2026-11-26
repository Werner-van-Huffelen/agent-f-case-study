import { useId, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { Badge } from '../Badge';
import { Icon } from '../Icons';
import type { StepListProps } from './StepList.types';

/** Grouped steps, one group open at a time. Up and Down move between headers and the open group's items. */
const StepList = ({ groups, currentKey, onSelect, defaultOpenKey, ariaLabel, className = '' }: StepListProps) => {
  const baseId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [openKey, setOpenKey] = useState<string | null>(() => {
    if (defaultOpenKey) return defaultOpenKey;
    const withCurrent = groups.find((g) => g.items.some((i) => i.key === currentKey));
    return (withCurrent ?? groups[0])?.key ?? null;
  });

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys = ['ArrowDown', 'ArrowUp', 'Home', 'End'];
    if (!keys.includes(event.key)) return;
    const stops = Array.from(rootRef.current?.querySelectorAll<HTMLElement>('[data-steplist-stop]') ?? []).filter(
      (el) => !el.closest('[hidden]'),
    );
    const index = stops.indexOf(document.activeElement as HTMLElement);
    if (index === -1) return;
    event.preventDefault();
    let next = index;
    if (event.key === 'ArrowDown') next = Math.min(stops.length - 1, index + 1);
    if (event.key === 'ArrowUp') next = Math.max(0, index - 1);
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = stops.length - 1;
    stops[next]?.focus();
  };

  return (
    <div
      ref={rootRef}
      role="group"
      aria-label={ariaLabel}
      className={['ds-steplist', className].filter(Boolean).join(' ')}
      onKeyDown={onKeyDown}
    >
      {groups.map((group) => {
        const open = group.key === openKey;
        const panelId = `${baseId}-${group.key}`;
        return (
          <section key={group.key} className={['ds-steplist__group', open ? 'ds-steplist__group--open' : ''].filter(Boolean).join(' ')}>
            <h3 className="ds-steplist__heading">
              <button
                type="button"
                className="ds-steplist__toggle"
                aria-expanded={open}
                aria-controls={panelId}
                data-steplist-stop=""
                onClick={() => setOpenKey(open ? null : group.key)}
              >
                <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
                <span className="ds-steplist__group-title">{group.title}</span>
                <span className="ds-steplist__count">{group.items.length}</span>
              </button>
            </h3>
            <ul id={panelId} className="ds-steplist__items" hidden={!open}>
              {group.items.map((item) => {
                const current = item.key === currentKey;
                return (
                  <li key={item.key} className="ds-steplist__li">
                    <button
                      type="button"
                      className={['ds-steplist__item', current ? 'ds-steplist__item--current' : ''].filter(Boolean).join(' ')}
                      aria-current={current ? 'step' : undefined}
                      data-steplist-stop=""
                      onClick={() => onSelect(item.key)}
                    >
                      <span className="ds-steplist__text">
                        <span className="ds-steplist__title">{item.title}</span>
                        {item.description && <span className="ds-steplist__description">{item.description}</span>}
                      </span>
                      <span className="ds-steplist__tags">
                        {item.quickLabel && (
                          <Badge size="sm" color="gray" type="badge-color">
                            {item.quickLabel}
                          </Badge>
                        )}
                        {item.urgencyLabel && (
                          <Badge size="sm" color={item.urgencyColor ?? 'gray'}>
                            {item.urgencyLabel}
                          </Badge>
                        )}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
};

StepList.displayName = 'StepList';

export { StepList };
export default StepList;
