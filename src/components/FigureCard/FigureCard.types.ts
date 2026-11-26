import type { ReactNode } from 'react';
import type { AmountState } from '../Amount';

export interface FigureCardProps {
  /** What the figure is, e.g. "Open receivables". */
  label: string;
  /** Icon in front of the label. Decorative. */
  icon?: ReactNode;
  /** One line of context under the figure, e.g. "From 214 invoices". */
  context?: string;
  /** Opens the figure's lineage. The whole card is then a button. */
  onOpen?: () => void;
  /** Provisional figures say so, in words. */
  state?: AmountState;
  /** Why the figure is provisional or unknown, in words. */
  stateLabel?: string;
  /** The figure as money, in integer cents (null when unknown). Use this or count. */
  cents?: number | null;
  currency?: string;
  locale?: string;
  /** The figure as a plain count. */
  count?: number;
  className?: string;
}
