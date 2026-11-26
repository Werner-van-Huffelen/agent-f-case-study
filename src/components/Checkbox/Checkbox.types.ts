export type CheckboxSize = 'sm' | 'md';

export interface CheckboxProps {
  checked?: boolean;
  /** Partly selected, e.g. a "select all" over a list where only some are chosen. */
  indeterminate?: boolean;
  onCheckedChange?: (checked: boolean) => void;
  size?: CheckboxSize;
  label?: string;
  supportingText?: string;
  /** Accessible name when there is no visible label. */
  ariaLabel?: string;
  disabled?: boolean;
  className?: string;
}
