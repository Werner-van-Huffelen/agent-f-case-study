import type { ReactNode } from 'react';

/* ---- Select Menu Item (3281:380429) ---- */
export type SelectMenuItemSize = 'sm' | 'md';
export type SelectMenuItemType = 'default' | 'icon-leading' | 'avatar-leading' | 'dot-leading';

export interface SelectMenuItem {
  key: string;
  label: string;
  supportingText?: string;
  icon?: ReactNode;
  avatar?: ReactNode;
  dotColor?: string;
  disabled?: boolean;
}

/* ---- Dropdown List Item (3281:382793) ---- */
export interface DropdownListItem {
  key: string;
  label: string;
  supportingText?: string;
  icon?: ReactNode;
  shortcut?: string;
  checkbox?: boolean;
  checked?: boolean;
  disabled?: boolean;
  divider?: boolean;
}

/* ---- Dropdown List Header (3281:382878) ---- */
export type DropdownHeaderType = 'header' | 'avatar-group';

export interface DropdownHeaderProps {
  type?: DropdownHeaderType;
  title?: string;
  avatars?: ReactNode[];
  className?: string;
}

/* ---- Dropdown Trigger (3281:383083) ---- */
export type DropdownTriggerType = 'button' | 'icon' | 'avatar';

export interface DropdownProps {
  /** Trigger type */
  triggerType?: DropdownTriggerType;
  /** Trigger label (for button type) */
  triggerLabel?: string;
  /** Trigger icon (for icon type) */
  triggerIcon?: ReactNode;
  /** Avatar element (for avatar type) */
  avatar?: ReactNode;
  /** Menu items */
  items: DropdownListItem[];
  /** Header configuration */
  header?: DropdownHeaderProps;
  /** Callback when an item is clicked */
  onSelect?: (key: string) => void;
  /** Additional CSS class */
  className?: string;
}

/* ---- Select (3281:377673) ---- */
export type SelectSize = 'sm' | 'md';
export type SelectType = 'default' | 'icon-leading' | 'avatar-leading' | 'dot-leading' | 'search' | 'tags';
export type SelectState = 'placeholder' | 'default' | 'focused' | 'open' | 'disabled';

export interface SelectProps {
  /** Label text */
  label?: string;
  /** Show required asterisk */
  required?: boolean;
  /** Help icon element */
  helpIcon?: ReactNode;
  /** Hint text below the input */
  hintText?: string;
  /** Placeholder text */
  placeholder?: string;
  /** Select size */
  size?: SelectSize;
  /** Leading content type */
  type?: SelectType;
  /** Leading icon (for type='icon-leading') */
  leadingIcon?: ReactNode;
  /** Options list */
  options: SelectMenuItem[];
  /** Currently selected value */
  value?: string;
  /** Callback on value change */
  onChange?: (key: string) => void;
  /** Menu item type */
  menuItemType?: SelectMenuItemType;
  /** Show supporting text in menu items */
  showSupportingText?: boolean;
  /** Disabled state */
  disabled?: boolean;
  /** Additional CSS class */
  className?: string;
}
