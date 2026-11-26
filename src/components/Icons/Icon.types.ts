export type IconSize = 12 | 16 | 20 | 24 | 28 | 32;

export interface IconProps {
  /** Icon name matching the Figma component name */
  name: string;
  /** Icon size in px (default 24) */
  size?: IconSize | number;
  /** Icon color — inherits currentColor by default */
  color?: string;
  /** Additional CSS class */
  className?: string;
  /** Accessible label — if omitted, icon is decorative (aria-hidden) */
  'aria-label'?: string;
}
