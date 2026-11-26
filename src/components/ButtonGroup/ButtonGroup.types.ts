import type { ReactNode } from 'react';

export type ButtonGroupItemIcon = 'none' | 'leading' | 'only' | 'dot';
export type ButtonGroupItemState = 'default' | 'hover' | 'focused' | 'disabled';
export type ButtonGroupVariant = 'default' | 'tabs';

export interface ButtonGroupItem {
  /** Unique key for this item */
  key: string;
  /** Label text (hidden when icon='only') */
  label?: string;
  /** Leading icon element (used when icon='leading' or 'only') */
  icon?: ReactNode;
  /** Show a status dot instead of an icon */
  dot?: boolean;
  /** Whether this item is disabled */
  disabled?: boolean;
}

export interface ButtonGroupProps {
  /** Array of button items */
  items: ButtonGroupItem[];
  /** Currently selected item key(s) */
  value?: string;
  /** Callback when selection changes */
  onChange?: (key: string) => void;
  /** Icon display mode — applies to all items */
  icon?: ButtonGroupItemIcon;
  /** Visual variant: default (bordered pills) or tabs (gray bg container) */
  variant?: ButtonGroupVariant;
  /** Additional CSS class */
  className?: string;
}
