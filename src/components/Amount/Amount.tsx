import React from 'react';
import { formatMoney } from '../../data/money';
import type { AmountProps } from './Amount.types';

const DASH = '–';

function tryFormat(cents: number | null, currency: string, locale: string): string | null {
  if (cents === null) return null;
  try {
    return formatMoney(cents, currency, locale);
  } catch {
    // Invalid currency, locale or cents: show the unknown state, never crash the screen.
    return null;
  }
}

const Amount: React.FC<AmountProps> = ({
  cents,
  currency,
  locale,
  state = 'final',
  onOpen,
  label,
  stateLabel,
  align = 'end',
  className = '',
  ...aria
}) => {
  const formatted = state === 'unknown' ? null : tryFormat(cents, currency, locale);
  // Without a value there is nothing to show, whatever the state says. Never 0.
  const isUnknown = formatted === null;
  const isProvisional = !isUnknown && state === 'provisional';
  const showStateLabel = (isUnknown || isProvisional) && !!stateLabel;

  const classes = [
    'ds-amount',
    `ds-amount--${align}`,
    isUnknown ? 'ds-amount--unknown' : '',
    isProvisional ? 'ds-amount--provisional' : '',
    onOpen ? 'ds-amount--interactive' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const content = (
    <>
      <span className="ds-amount__value" aria-hidden={isUnknown ? true : undefined}>
        {isUnknown ? DASH : formatted}
      </span>
      {showStateLabel && <span className="ds-amount__state-label">{stateLabel}</span>}
    </>
  );

  if (onOpen) {
    // The name keeps the value and the state: "Open receivables, €12,500.00, provisional".
    const name = label
      ? [label, formatted, showStateLabel ? stateLabel : null].filter(Boolean).join(', ')
      : undefined;
    return (
      <button type="button" {...aria} className={classes} onClick={onOpen} aria-label={name}>
        {content}
      </button>
    );
  }

  return (
    <span {...aria} className={classes}>
      {content}
    </span>
  );
};

Amount.displayName = 'Amount';

export { Amount };
export default Amount;
