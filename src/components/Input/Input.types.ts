import type { InputHTMLAttributes, TextareaHTMLAttributes, ReactNode } from 'react';

/* ---- Input Field (1090:57817) ---- */
export type InputSize = 'sm' | 'md';
export type InputType =
  | 'default'
  | 'leading-dropdown'
  | 'trailing-dropdown'
  | 'leading-text'
  | 'payment-input'
  | 'tags'
  | 'trailing-button';

export interface InputFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'type'> {
  /** Label text */
  label?: string;
  /** Show required asterisk */
  required?: boolean;
  /** Help icon element */
  helpIcon?: ReactNode;
  /** Hint text below the input */
  hintText?: string;
  /** Input size */
  size?: InputSize;
  /** Input type variant */
  inputType?: InputType;
  /** Show error/destructive state */
  destructive?: boolean;
  /** Error message (shown when destructive) */
  errorMessage?: string;
  /** Leading icon element */
  iconLeading?: ReactNode;
  /** Leading text add-on (for 'leading-text' type) */
  leadingText?: string;
  /** Trailing button label (for 'trailing-button' type) */
  trailingButtonLabel?: string;
  /** Trailing button click handler */
  onTrailingButtonClick?: () => void;
  /** HTML input type */
  htmlType?: string;
  /** Additional CSS class */
  className?: string;
}

/* ---- Textarea (1238:278) ---- */
export type TextareaType = 'default' | 'tags';

export interface TextareaFieldProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'type'> {
  /** Label text */
  label?: string;
  /** Show required asterisk */
  required?: boolean;
  /** Help icon element */
  helpIcon?: ReactNode;
  /** Hint text below the input */
  hintText?: string;
  /** Textarea type */
  type?: TextareaType;
  /** Show error/destructive state */
  destructive?: boolean;
  /** Error message */
  errorMessage?: string;
  /** Show resize handle */
  resizable?: boolean;
  /** Additional CSS class */
  className?: string;
}

/* ---- Verification Code Input (1106:66757) ---- */
export type VerificationCodeSize = 'sm' | 'md' | 'lg';
export type VerificationCodeDigits = 4 | 6;

export interface VerificationCodeFieldProps {
  /** Label text */
  label?: string;
  /** Hint text */
  hintText?: string;
  /** Size */
  size?: VerificationCodeSize;
  /** Number of digits */
  digits?: VerificationCodeDigits;
  /** Current value */
  value?: string;
  /** Callback on value change */
  onChange?: (value: string) => void;
  /** Disabled state */
  disabled?: boolean;
  /** Additional CSS class */
  className?: string;
}
