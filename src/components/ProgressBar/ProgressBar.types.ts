export interface ProgressBarProps {
  /** Current value, 0 to max. */
  value: number;
  /** The value that means done. */
  max: number;
  /** The text shown with the bar, e.g. "4 of 5 done". It is also the spoken value. */
  label: string;
  /** Where the label sits relative to the bar. */
  labelPosition?: 'above' | 'beside';
  /** Accessible name of the bar, when the label alone ("4 of 5 done") says too little. */
  ariaLabel?: string;
  className?: string;
}
