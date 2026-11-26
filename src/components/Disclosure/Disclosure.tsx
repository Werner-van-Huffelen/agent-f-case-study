import { useId, useState } from 'react';
import { Icon } from '../Icons';
import type { DisclosureProps } from './Disclosure.types';

/** Details on demand: one quiet toggle, and what it opens. Closed content is hidden, not removed. */
const Disclosure = ({ label, ariaLabel, aside, defaultOpen = false, onToggle, children, className = '' }: DisclosureProps) => {
  const panelId = useId();
  const [open, setOpen] = useState(defaultOpen);

  const toggle = () => {
    setOpen(!open);
    onToggle?.(!open);
  };

  return (
    <div className={['ds-disclosure', open ? 'ds-disclosure--open' : '', className].filter(Boolean).join(' ')}>
      <div className="ds-disclosure__head">
        <button type="button" className="ds-disclosure__toggle" aria-label={ariaLabel} aria-expanded={open} aria-controls={panelId} onClick={toggle}>
          <Icon name={open ? 'chevron-down' : 'chevron-right'} size={16} />
          <span className="ds-disclosure__label">{label}</span>
        </button>
        {aside && <span className="ds-disclosure__aside">{aside}</span>}
      </div>
      <div id={panelId} className="ds-disclosure__panel" hidden={!open}>
        {children}
      </div>
    </div>
  );
};

Disclosure.displayName = 'Disclosure';

export { Disclosure };
export default Disclosure;
