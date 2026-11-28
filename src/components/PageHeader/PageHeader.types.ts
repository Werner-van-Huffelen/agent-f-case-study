import type { ReactNode } from 'react';

export interface PageHeaderSearch {
  /** Visible hint in the field, e.g. "Search". */
  label: string;
  /** The shortcut shown in the field, e.g. "⌘K". */
  shortcut?: string;
  /** Opens the search (the command palette). */
  onOpen: () => void;
}

export interface PageHeaderGuide {
  /** Text of the button, e.g. "Ask your guide" or "Close the guide". */
  label: string;
  /** Whether the guide is open. */
  pressed: boolean;
  onToggle: () => void;
}

export interface PageHeaderBack {
  /** Text of the link, e.g. "All groups". */
  label: string;
  onClick: () => void;
}

export interface PageHeaderProps {
  /** The page's title: its job. Rendered as the one h1. */
  title: string;
  /** Id for the title, for a section that names itself by it. */
  titleId?: string;
  /** One muted line under the title. */
  subtitle?: string;
  /** A link back to the level above, shown over the title where the page has a level below it. */
  back?: PageHeaderBack;
  /** Small status elements beside the title, such as a badge. */
  meta?: ReactNode;
  /** Search as a field that opens the command palette. */
  search?: PageHeaderSearch;
  /** The button that opens and closes the guide. */
  guide?: PageHeaderGuide;
  /** Tabs that switch the page's views, sitting on the header's hairline between the title and the tools. */
  tabs?: ReactNode;
  /** Small tools placed before the search, such as an icon button for help. */
  toolsStart?: ReactNode;
  /** The page's own actions: an outline secondary, a filled primary or the one coral cta. */
  actions?: ReactNode;
  className?: string;
}
