import { useState } from 'react';

export interface MaskedValueProps {
  /** The real value. Shown only after the person asks. */
  value: string;
  /** What is shown until then (for example the first letter and the domain of an e-mail address). */
  masked: string;
  /** The button's text while the value is hidden, e.g. "Show". */
  showLabel: string;
  /** The button's text while it is shown, e.g. "Hide". */
  hideLabel: string;
  /** Names the value for screen readers: "IBAN" makes the button "Show IBAN". */
  name: string;
  className?: string;
}

/** A sensitive detail (IBAN, e-mail address, contact person): hidden by default, shown on request. */
export function MaskedValue({ value, masked, showLabel, hideLabel, name, className = '' }: MaskedValueProps) {
  const [shown, setShown] = useState(false);
  return (
    <span className={['ds-masked', className].filter(Boolean).join(' ')}>
      <span className="ds-masked__value">{shown ? value : masked}</span>
      <button type="button" className="ds-masked__toggle" aria-pressed={shown} aria-label={`${shown ? hideLabel : showLabel} ${name}`} onClick={() => setShown((was) => !was)}>
        {shown ? hideLabel : showLabel}
      </button>
    </span>
  );
}
