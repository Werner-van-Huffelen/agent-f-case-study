import type { AriaAttributes } from 'react';

export type AmountState = 'final' | 'provisional' | 'unknown';
export type AmountAlign = 'start' | 'end';

interface AmountBaseProps
  extends Omit<AriaAttributes, 'aria-label' | 'aria-labelledby' | 'aria-hidden'> {
  /** ISO 4217 currency code, always shown. An invalid code renders the unknown state. */
  currency: string;
  /** BCP 47 locale used for formatting */
  locale: string;
  /** When given, the amount is a button that opens its lineage */
  onOpen?: () => void;
  /**
   * What the button opens, e.g. "Open receivables". It is part of the accessible name, never
   * the whole of it: the name is "label, value, state label".
   */
  label?: string;
  /** Alignment; end (block, full width) for table columns, start stays inline */
  align?: AmountAlign;
  /** Additional CSS class */
  className?: string;
}

/** Text for screen readers: why the amount is provisional, or why it is unknown. */
type WithOptionalStateLabel = { stateLabel?: string };
type WithRequiredStateLabel = { stateLabel: string };

export type AmountProps = AmountBaseProps &
  (
    | ({ /** Integer cents */ cents: number; state?: 'final' | 'provisional' } & WithOptionalStateLabel)
    // No value, or an unknown state: the amount must say why, in text
    | ({ cents: number; state: 'unknown' } & WithRequiredStateLabel)
    | ({ cents: null; state?: AmountState } & WithRequiredStateLabel)
  );
