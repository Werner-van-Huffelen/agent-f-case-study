export interface TabItem {
  key: string;
  label: string;
  /** Optional count shown after the label, e.g. decisions left. */
  count?: number;
  disabled?: boolean;
}

export interface TabsProps {
  items: TabItem[];
  /** Key of the selected tab. */
  value: string;
  onChange: (key: string) => void;
  /** Accessible name of the tab list (text comes from the caller). */
  ariaLabel: string;
  /** Prefix for tab ids: tab `${id}-tab-${key}`. */
  id?: string;
  /** Id of the panel that a tab controls. Without it, tabs get no `aria-controls` (no dangling references). */
  panelId?: (key: string) => string;
  className?: string;
}
