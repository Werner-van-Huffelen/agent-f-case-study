import type { ReactNode } from 'react';

export type RadioSize = 'sm' | 'md';
export type RadioItemType = 'radio-button' | 'checkbox' | 'icon-simple' | 'icon-card' | 'avatar' | 'payment-icon';

export interface RadioGroupItem {
  /** Unique value for this option */
  value: string;
  /** Primary label */
  label: string;
  /** Secondary text (e.g. price) */
  subtext?: string;
  /** Supporting description text */
  description?: string;
  /** Icon element (for icon-simple and icon-card types) */
  icon?: ReactNode;
  /** Avatar element (for avatar type) */
  avatar?: ReactNode;
  /** Payment icon element (for payment-icon type) */
  paymentIcon?: ReactNode;
  /** Badge element */
  badge?: ReactNode;
  /** Disabled state */
  disabled?: boolean;
}

export interface RadioGroupProps {
  /** Radio group name */
  name: string;
  /** Size variant */
  size?: RadioSize;
  /** Item type variant */
  type?: RadioItemType;
  /** Options list */
  items: RadioGroupItem[];
  /** Currently selected value */
  value?: string;
  /** Callback on selection change */
  onChange?: (value: string) => void;
  /** Additional CSS class */
  className?: string;
}

export interface RadioGroupItemProps {
  item: RadioGroupItem;
  name: string;
  size: RadioSize;
  type: RadioItemType;
  selected: boolean;
  disabled: boolean;
  onSelect: () => void;
}
