import { useId, useRef } from 'react';
import { Button } from '../Button';
import { useDialogBehavior } from '../_shared/useDialogBehavior';
import type { ModalProps } from './Modal.types';

const Modal = ({
  open,
  onCancel,
  onConfirm,
  title,
  description,
  confirmLabel,
  confirmDisabled = false,
  cancelLabel,
  confirming = false,
  confirmingLabel,
  children,
  className = '',
}: ModalProps) => {
  const ref = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const descId = useId();
  useDialogBehavior({ open, onClose: () => { if (!confirming) onCancel(); }, containerRef: ref, trapFocus: true });

  if (!open) return null;

  return (
    <div
      className="ds-modal__backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !confirming) onCancel();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descId : undefined}
        tabIndex={-1}
        className={['ds-modal', className].filter(Boolean).join(' ')}
      >
        <h2 id={titleId} className="ds-modal__title">
          {title}
        </h2>
        {description && (
          <p id={descId} className="ds-modal__description">
            {description}
          </p>
        )}
        {children && <div className="ds-modal__body">{children}</div>}
        <div className="ds-modal__actions">
          {/* Cancel gets focus first: the safe choice is the default. */}
          <Button hierarchy="secondary" onClick={onCancel} disabled={confirming} data-autofocus>
            {cancelLabel}
          </Button>
          <Button hierarchy="primary" onClick={onConfirm} loading={confirming} loadingText={confirmingLabel} disabled={confirmDisabled}>
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
};

Modal.displayName = 'Modal';

export { Modal };
export default Modal;
