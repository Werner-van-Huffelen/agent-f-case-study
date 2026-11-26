import type { ReactNode } from 'react';

export interface DisclosureProps {
  /** What the toggle says. It stays the same open or closed; `aria-expanded` says which. */
  label: string;
  /** A longer name for screen readers where several toggles say the same words; it should start with the label. */
  ariaLabel?: string;
  /** Something that sits at the right of the toggle's row, such as an amount. It stays visible when closed. */
  aside?: ReactNode;
  /** Opens at the start. */
  defaultOpen?: boolean;
  /** Called when the person opens or closes it. */
  onToggle?: (open: boolean) => void;
  /** What is shown on demand. It stays in the page while closed, so it keeps its state. */
  children: ReactNode;
  className?: string;
}
