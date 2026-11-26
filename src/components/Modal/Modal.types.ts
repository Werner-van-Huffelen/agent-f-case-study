import type { ReactNode } from 'react';

export interface ModalProps {
  open: boolean;
  /** Called on Esc, on the cancel button and on a click outside the dialog. */
  onCancel: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel: string;
  cancelLabel: string;
  /** Shows the loading state on the confirm button and disables cancelling by click. */
  confirming?: boolean;
  /** Text shown on the confirm button while confirming. */
  confirmingLabel?: string;
  children?: ReactNode;
  className?: string;
}
