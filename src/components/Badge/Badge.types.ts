import type { ReactNode } from 'react';

export type BadgeSize = 'sm' | 'md' | 'lg';
export type BadgeType = 'pill-color' | 'badge-color' | 'badge-modern';
export type BadgeColor =
  | 'gray'
  | 'brand'
  | 'error'
  | 'warning'
  | 'success'
  | 'gray-blue'
  | 'blue-light'
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'pink'
  | 'orange';
export type BadgeIcon = 'none' | 'dot' | 'country' | 'x-close' | 'avatar' | 'icon-trailing' | 'icon-leading' | 'only';

export interface BadgeProps {
  /** Badge label text */
  children?: ReactNode;
  /** Size variant */
  size?: BadgeSize;
  /** Visual type */
  type?: BadgeType;
  /** Color scheme */
  color?: BadgeColor;
  /** Icon display mode */
  icon?: BadgeIcon;
  /** Custom icon element (for leading, trailing, only, or avatar) */
  iconElement?: ReactNode;
  /** Country flag element */
  flag?: ReactNode;
  /** Avatar element */
  avatar?: ReactNode;
  /** Callback when X close is clicked */
  onClose?: () => void;
  /** Additional CSS class */
  className?: string;
}

export interface BadgeGroupProps {
  /** Badge label text */
  children?: ReactNode;
  /** Badge position relative to text */
  badge?: 'leading' | 'trailing';
  /** Size variant */
  size?: 'md' | 'lg';
  /** Visual type */
  type?: 'pill-color' | 'badge-modern';
  /** Color scheme */
  color?: 'gray' | 'brand' | 'error' | 'warning' | 'success';
  /** Show icon in the badge */
  showIcon?: boolean;
  /** Additional CSS class */
  className?: string;
}
