import type { ReactElement } from 'react';

export type TooltipPlacement = 'top' | 'bottom' | 'right';

export interface TooltipProps {
  /** The tip text. */
  content: string;
  placement?: TooltipPlacement;
  /** A single focusable element. It gets aria-describedby while the tip exists. */
  children: ReactElement<Record<string, unknown>>;
  className?: string;
}
