import type { ReactNode } from 'react';

export type AlertVariant = 'info' | 'warning' | 'error' | 'success';

export interface AlertProps {
  variant?: AlertVariant;
  title: string;
  /** Body text or content. */
  children?: ReactNode;
  /** Optional action, for example a secondary Button. */
  action?: ReactNode;
  className?: string;
}
