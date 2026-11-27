import type { ReactNode } from 'react';
import type { AmountState } from '../Amount';
import type { BadgeColor } from '../Badge';

export interface FigureCardProps {
  /** What the figure is, e.g. "Open receivables". */
  label: string;
  /** Icon in a small tile at the top of the card. Decorative. */
  icon?: ReactNode;
  /** A change beside the figure, e.g. "+47"; its tone colours it, and the words say what it means. */
  change?: { label: string; tone?: 'positive' | 'negative' | 'neutral' };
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
  /** A signal badge under the figure, with its words: for what the card says in colour (e.g. "Balanced", green with a check). A provisional figure gets an amber one from `stateLabel`. */
  status?: { label: string; color: BadgeColor; icon?: ReactNode };
  /** Colours the figure by how urgent it is. The card's label is the word that goes with it. */
  tone?: 'error' | 'warning' | 'gray';
  className?: string;
}
