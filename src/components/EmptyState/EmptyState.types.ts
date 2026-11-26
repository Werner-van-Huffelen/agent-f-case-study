import type { ReactNode } from 'react';

export interface EmptyStateProps {
  title: string;
  /** One line that says what is missing and what to do. */
  description?: string;
  /** Optional icon element. */
  icon?: ReactNode;
  /** Optional action, for example a Button. */
  action?: ReactNode;
  className?: string;
}
