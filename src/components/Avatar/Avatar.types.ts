import type { ReactNode } from 'react';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
export type AvatarStatusIcon = 'none' | 'online' | 'company' | 'verified';
export type AvatarProfileSize = 'sm' | 'md' | 'lg';

export interface AvatarProps {
  /** Image src URL */
  src?: string;
  /** Alt text for image */
  alt?: string;
  /** Size variant: xs=24, sm=32, md=40, lg=48, xl=56, 2xl=64 */
  size?: AvatarSize;
  /** Show placeholder user icon when no image */
  placeholder?: boolean;
  /** Show text initials when no image */
  initials?: string;
  /** Status icon overlay */
  statusIcon?: AvatarStatusIcon;
  /** Company logo element (for statusIcon='company') */
  companyLogo?: ReactNode;
  /** Additional CSS class */
  className?: string;
}

export interface AvatarGroupProps {
  /** Array of avatar src URLs */
  avatars: { src?: string; alt?: string; initials?: string }[];
  /** Size: xs=24, sm=32, md=40 */
  size?: 'xs' | 'sm' | 'md';
  /** Show "+N more" counter */
  showMore?: boolean;
  /** Extra count beyond visible avatars */
  moreCount?: number;
  /** Show add button */
  showAddButton?: boolean;
  /** Add button click handler */
  onAddClick?: () => void;
  /** Additional CSS class */
  className?: string;
}

export interface AvatarLabelGroupProps {
  /** Image src URL */
  src?: string;
  /** Alt text */
  alt?: string;
  /** Avatar initials fallback */
  initials?: string;
  /** Size variant */
  size?: 'sm' | 'md' | 'lg' | 'xl';
  /** Primary name text */
  name: string;
  /** Secondary text (email, role, etc.) */
  secondaryText?: string;
  /** Status icon overlay */
  statusIcon?: AvatarStatusIcon;
  /** Company logo element */
  companyLogo?: ReactNode;
  /** Additional CSS class */
  className?: string;
}

export interface AvatarProfilePhotoProps {
  /** Image src URL */
  src?: string;
  /** Alt text */
  alt?: string;
  /** Show placeholder icon */
  placeholder?: boolean;
  /** Show text initials */
  initials?: string;
  /** Size: sm=72, md=96, lg=160 */
  size?: AvatarProfileSize;
  /** Show verified badge */
  verified?: boolean;
  /** Additional CSS class */
  className?: string;
}
