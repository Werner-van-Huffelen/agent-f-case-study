export type ToggleSize = 'sm' | 'md';
export type ToggleType = 'default' | 'slim';

export interface ToggleProps {
  /** Whether the toggle is on */
  pressed?: boolean;
  /** Callback when toggled */
  onPressedChange?: (pressed: boolean) => void;
  /** Size variant */
  size?: ToggleSize;
  /** Visual type */
  type?: ToggleType;
  /** Label text */
  label?: string;
  /** Supporting text below label */
  supportingText?: string;
  /** Disabled state */
  disabled?: boolean;
  /** Additional CSS class */
  className?: string;
}
