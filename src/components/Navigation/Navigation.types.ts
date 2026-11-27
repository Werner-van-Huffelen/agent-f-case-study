import type { ReactNode } from 'react';

/* ---- Nav Item Base (1152:89220) ---- */
export interface NavItem {
  key: string;
  label: string;
  icon?: ReactNode;
  badge?: string | number;
  dot?: boolean;
  /** Colours the badge by how urgent it is: red, amber or grey. The badge text is the word that goes with it. */
  badgeTone?: 'error' | 'warning' | 'gray';
  /** The short count shown on the icon when the sidebar is collapsed to its rail. Without it, a badge shows as a small dot. */
  compactBadge?: string | number;
  disabled?: boolean;
  href?: string;
  children?: NavItem[];
  /** When true, render a horizontal divider immediately before this item */
  divider?: boolean;
  /** A small second control beside the item, such as removing a saved view. It shows on hover and focus, and not in the collapsed rail. */
  action?: { label: string; icon: ReactNode; onPress: () => void };
  /** Heading of the section this item belongs to. Consecutive items with the same section share one heading and one labelled group. */
  section?: string;
}

/* ---- Nav Item Button (1165:736) ---- */
export type NavItemButtonSize = 'md' | 'lg';

export interface NavItemButtonProps {
  icon: ReactNode;
  size?: NavItemButtonSize;
  current?: boolean;
  onClick?: () => void;
  'aria-label'?: string;
  className?: string;
}

/* ---- Nav Item Base (1152:89220) ---- */
export interface NavItemBaseProps {
  item: NavItem;
  current?: boolean;
  showIcon?: boolean;
  showBadge?: boolean;
  showDot?: boolean;
  showChevron?: boolean;
  indented?: boolean;
  /** Icon only, for the collapsed sidebar: a labelled button with a tooltip and the count as a small badge. */
  collapsed?: boolean;
  onClick?: (key: string) => void;
  className?: string;
}

/* ---- Nav Dropdown (1152:90366) ---- */
export interface NavDropdownProps {
  item: NavItem;
  current?: boolean;
  defaultOpen?: boolean;
  onClick?: (key: string) => void;
  className?: string;
}

/* ---- Menu Button (1161:14070) ---- */
export interface NavMenuButtonProps {
  opened?: boolean;
  onClick?: () => void;
  className?: string;
}

/* ---- Account Card (7891:87996) ---- */
export type NavAccountCardType = 'card' | 'simple';

export interface NavAccountCardProps {
  type?: NavAccountCardType;
  name: string;
  email: string;
  avatarSrc?: string;
  avatarInitials?: string;
  menuItems?: NavAccountMenuItem[];
  onMenuItemClick?: (key: string) => void;
  className?: string;
}

/* ---- Account Card Menu Item (7891:71338) ---- */
export interface NavAccountMenuItem {
  key: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  type?: 'menu-item' | 'account';
  avatarSrc?: string;
  name?: string;
  email?: string;
}

/* ---- Featured Card (1157:90307) ---- */
export type NavFeaturedCardType =
  | 'progress-bar' | 'progress-circle' | 'image' | 'cookie-preferences'
  | 'referral-link' | 'onboarding-steps' | 'upgrade-cta' | 'support-cta'
  | 'event-cta' | 'message' | 'current-projects' | 'free-trial-cta' | 'qr-code';

export interface NavFeaturedCardProps {
  title?: string;
  description?: string;
  showCloseButton?: boolean;
  onClose?: () => void;
  /** Current value of the progress bar, 0 to progressMax. */
  progress?: number;
  /** The value that means done. Defaults to 100. */
  progressMax?: number;
  /** Text next to the bar, e.g. "3 of 5 done". Without it the real percentage is shown. */
  progressLabel?: string;
  image?: ReactNode;
  children?: ReactNode;
  className?: string;
}

/* ---- Sidebar Navigation (1158:90768) ---- */
export type SidebarStyle = 'simple' | 'dual-tier' | 'slim' | 'sections-dividers' | 'sections-subheadings';
export type SidebarBreakpoint = 'desktop' | 'mobile';

export interface SidebarNavigationProps {
  style?: SidebarStyle;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  logo?: ReactNode;
  items: NavItem[];
  secondaryItems?: NavItem[];
  featuredCard?: NavFeaturedCardProps;
  accountCard?: NavAccountCardProps;
  /** Content pinned to the bottom of the sidebar, e.g. the current role and its actions. */
  footer?: ReactNode;
  /** An icon-only rail: the logo mark, the items as labelled icons with tooltips and small count badges, no sections, search or cards. */
  collapsed?: boolean;
  /** When given, a button at the top collapses and expands the sidebar. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Accessible name of that button, for the current state: "Collapse the menu" when expanded, "Expand the menu" when collapsed. */
  collapseLabel?: string;
  /** Shortcut shown in the button's tooltip, e.g. "⌘\\". */
  collapseShortcut?: string;
  searchPlaceholder?: string;
  searchShortcut?: string;
  onSearch?: (query: string) => void;
  /** Key of the currently active item (matches NavItem.key, including children) */
  currentKey?: string;
  /** Click handler fired with the activated item key */
  onItemClick?: (key: string) => void;
  className?: string;
}

/* ---- Header Navigation (1207:1678) ---- */
export type HeaderStyle = 'simple' | 'dual-tier';

export interface HeaderNavigationProps {
  style?: HeaderStyle;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  logo?: ReactNode;
  items: NavItem[];
  currentKey?: string;
  onItemClick?: (key: string) => void;
  actions?: ReactNode;
  className?: string;
}
