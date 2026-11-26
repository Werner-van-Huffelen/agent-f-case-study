import { useId } from 'react';
import type { ProgressBarProps } from './ProgressBar.types';

/** A bar with its meaning in words beside it. The label is the text, so the bar never relies on colour alone. */
const ProgressBar = ({ value, max, label, labelPosition = 'beside', ariaLabel, className = '' }: ProgressBarProps) => {
  const labelId = useId();
  const safeMax = max > 0 ? max : 1;
  const safeValue = Math.min(safeMax, Math.max(0, value));

  return (
    <div className={['ds-progress', `ds-progress--${labelPosition}`, className].filter(Boolean).join(' ')}>
      <progress
        role="progressbar"
        className="ds-progress__bar"
        value={safeValue}
        max={safeMax}
        aria-valuemin={0}
        aria-valuenow={safeValue}
        aria-valuemax={safeMax}
        aria-valuetext={label}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabel ? undefined : labelId}
      />
      <span id={labelId} className="ds-progress__label">
        {label}
      </span>
    </div>
  );
};

ProgressBar.displayName = 'ProgressBar';

export { ProgressBar };
export default ProgressBar;
