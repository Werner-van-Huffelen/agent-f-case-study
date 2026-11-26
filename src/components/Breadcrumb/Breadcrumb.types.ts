export interface BreadcrumbItem {
  key: string;
  label: string;
  /** Called when the step is chosen. Ignored on the last step. */
  onClick?: () => void;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  /** Accessible name of the navigation landmark. */
  ariaLabel: string;
  className?: string;
}
