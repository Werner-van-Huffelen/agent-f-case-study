import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonSize = 'sm' | 'md' | 'lg' | 'xl';
export type ButtonHierarchy = 'cta' | 'brand' | 'primary' | 'secondary' | 'link-color' | 'link-gray';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Button size — maps to Figma Size variant */
  size?: ButtonSize;
  /** Visual hierarchy — maps to Figma Hierarchy variant */
  hierarchy?: ButtonHierarchy;
  /** Render as icon-only square button */
  iconOnly?: boolean;
  /** Leading icon element */
  iconLeading?: ReactNode;
  /** Trailing icon element */
  iconTrailing?: ReactNode;
  /** Show loading spinner */
  loading?: boolean;
  /** Text to show while loading (replaces children) */
  loadingText?: string;
  /** Button content */
  children?: ReactNode;
}
