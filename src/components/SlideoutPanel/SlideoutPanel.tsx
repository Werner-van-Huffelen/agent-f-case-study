import { useId, useRef } from 'react';
import { Icon } from '../Icons';
import { Tabs } from '../Tabs';
import { useDialogBehavior } from '../_shared/useDialogBehavior';
import type { SlideoutPanelProps } from './SlideoutPanel.types';

const SlideoutPanel = ({
  open,
  onClose,
  title,
  closeLabel,
  tabs,
  footer,
  children,
  className = '',
}: SlideoutPanelProps) => {
  const ref = useRef<HTMLElement>(null);
  const titleId = useId();
  useDialogBehavior({ open, onClose, containerRef: ref });

  if (!open) return null;

  return (
    <aside
      ref={ref}
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      tabIndex={-1}
      className={['ds-slideout', className].filter(Boolean).join(' ')}
    >
      <header className="ds-slideout__header">
        <h2 id={titleId} className="ds-slideout__title">
          {title}
        </h2>
        <button type="button" className="ds-slideout__close" aria-label={closeLabel} onClick={onClose}>
          <Icon name="x-close" size={20} />
        </button>
      </header>
      {tabs && (
        <div className="ds-slideout__tabs">
          <Tabs {...tabs} />
        </div>
      )}
      <div className="ds-slideout__body">{children}</div>
      {footer && <footer className="ds-slideout__footer">{footer}</footer>}
    </aside>
  );
};

SlideoutPanel.displayName = 'SlideoutPanel';

export { SlideoutPanel };
export default SlideoutPanel;
