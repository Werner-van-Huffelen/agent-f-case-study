import type { ReactNode } from 'react';

export type TagSize = 'sm' | 'md' | 'lg';
export type TagIcon = 'none' | 'country' | 'avatar' | 'dot';
export type TagAction = 'text-only' | 'x-close' | 'count';

export interface TagProps {
  /** Tag label text */
  children: ReactNode;
  /** Size variant */
  size?: TagSize;
  /** Leading icon/indicator mode */
  icon?: TagIcon;
  /** Trailing action */
  action?: TagAction;
  /** Show a leading checkbox */
  checkbox?: boolean;
  /** Checkbox checked state */
  checked?: boolean;
  /** Checkbox onChange handler */
  onCheckedChange?: (checked: boolean) => void;
  /** Count number displayed in trailing count badge */
  count?: number;
  /** Country flag element (for icon='country') */
  flag?: ReactNode;
  /** Avatar element (for icon='avatar') */
  avatar?: ReactNode;
  /** Callback when X close is clicked */
  onClose?: () => void;
  /** Disabled state */
  disabled?: boolean;
  /** Additional CSS class */
  className?: string;
  /** Click handler for the tag itself */
  onClick?: () => void;
}
