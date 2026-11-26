import { cloneElement, useId, useState } from 'react';
import type { KeyboardEvent } from 'react';
import type { TooltipProps } from './Tooltip.types';

const Tooltip = ({ content, placement = 'top', children, className = '' }: TooltipProps) => {
  const id = useId();
  const [open, setOpen] = useState(false);

  const onKeyDown = (e: KeyboardEvent) => {
    if (open && e.key === 'Escape') {
      e.stopPropagation(); // dismiss the tip only, not a dialog around it
      setOpen(false);
    }
  };

  return (
    <span
      className={['ds-tooltip', className].filter(Boolean).join(' ')}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => setOpen(true)}
      onBlur={() => setOpen(false)}
      onKeyDown={onKeyDown}
    >
      {cloneElement(children, {
        'aria-describedby': [children.props['aria-describedby'], id].filter(Boolean).join(' '),
      })}
      <span
        id={id}
        role="tooltip"
        hidden={!open}
        className={['ds-tooltip__bubble', `ds-tooltip__bubble--${placement}`].join(' ')}
      >
        {content}
      </span>
    </span>
  );
};

Tooltip.displayName = 'Tooltip';

export { Tooltip };
export default Tooltip;
