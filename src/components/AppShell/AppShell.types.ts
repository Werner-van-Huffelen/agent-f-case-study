import type { ReactNode } from 'react';

export interface AppShellSearch {
  /** Visible text of the search hint, e.g. "Search". */
  label: string;
  /** The shortcut shown beside it, e.g. "⌘K". */
  shortcut?: string;
  /** Opens the search (the command palette). */
  onOpen: () => void;
}

export interface AppShellProps {
  /** The sidebar, normally a SidebarNavigation. Rendered inside the nav landmark. */
  sidebar: ReactNode;
  /** Accessible name of the sidebar landmark. */
  sidebarLabel: string;
  /** Set to false when the sidebar content brings its own navigation landmark (e.g. SidebarNavigation), to avoid nesting two. */
  sidebarLandmark?: boolean;
  /** Narrows the sidebar to an icon-only rail (about 64px), with a smooth width change. The sidebar content decides how it looks collapsed (SidebarNavigation `collapsed`). */
  sidebarCollapsed?: boolean;
  /**
   * Where the panel sits, per view: `side` (a column on the right, e.g. the guide or lineage),
   * `bottom` (below the content, full width, e.g. an ask box) or `floating` (on top of the content,
   * centred near the bottom). Default `side`.
   */
  panelPlacement?: 'side' | 'bottom' | 'floating';
  /** Left side of the top bar, normally a Breadcrumb. */
  breadcrumb?: ReactNode;
  search?: AppShellSearch;
  /** Right side of the top bar, before the avatar: buttons for the actions of this screen. */
  actions?: ReactNode;
  /** The avatar, last in the top bar. */
  avatar?: ReactNode;
  /** Accessible name of the top bar landmark. */
  headerLabel: string;
  /** The right-hand panel (the guide or the lineage). Not rendered when absent. */
  panel?: ReactNode;
  /** Accessible name of the panel landmark. Required with panel. */
  panelLabel?: string;
  /** Text of the skip link, e.g. "Skip to the content". */
  skipLabel: string;
  /** The content area. */
  children: ReactNode;
  className?: string;
}
