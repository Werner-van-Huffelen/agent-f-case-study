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
  /** The confirm button can't be pressed yet, e.g. until a required box is ticked. */
  confirmDisabled?: boolean;
  /** Shows the loading state on the confirm button and disables cancelling by click. */
  confirming?: boolean;
  /** Text shown on the confirm button while confirming. */
  confirmingLabel?: string;
  children?: ReactNode;
  className?: string;
}
