import type { ReactNode } from 'react';
import type { TabsProps } from '../Tabs/Tabs.types';

export interface CommandPaletteItem {
  key: string;
  label: string;
  description?: string;
  /** Small trailing content: a type label, or an `Amount` (never a pre-formatted amount string). */
  meta?: ReactNode;
  icon?: ReactNode;
}

export interface CommandPaletteGroup {
  key: string;
  /** Small heading above the group. */
  heading: string;
  items: CommandPaletteItem[];
}

export interface CommandPaletteHint {
  /** Key caps, e.g. "↑↓", "↵", "Esc". */
  keys: string;
  label: string;
}

export interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  /** Accessible name of the dialog. */
  title: string;
  query: string;
  onQueryChange: (query: string) => void;
  placeholder: string;
  /** Tabs to filter result types. The caller filters the groups. */
  tabs?: TabsProps;
  /** Already-filtered results. The palette doesn't search. */
  groups: CommandPaletteGroup[];
  onSelect: (item: CommandPaletteItem) => void;
  /** Shown when there are no results. */
  emptyText: string;
  /** Keyboard hints for the footer. */
  hints: CommandPaletteHint[];
  className?: string;
}
