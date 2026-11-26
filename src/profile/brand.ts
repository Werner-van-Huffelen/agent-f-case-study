import type { Permissions, Profile } from './types';

/** Sets the brand colours as CSS variables on the document root (or another element, for tests). */
export function applyBrand(profile: Profile, root: HTMLElement = document.documentElement): void {
  root.style.setProperty('--ds-brand', profile.brand.accent);
  root.style.setProperty('--ds-brand-light', profile.brand.accentLight);
  root.style.setProperty('--ds-brand-dark', profile.brand.accentDark);
}

/** What a role gets when the profile doesn't define it: nothing but the overview. */
export const RESTRICTED_PERMISSIONS: Readonly<Permissions> = Object.freeze({
  canDecide: false,
  canSignOff: false,
  canSeeBankDetails: false,
  canSeeContactDetails: false,
  view: 'overview',
});

export function getPermissions(profile: Profile, roleId: string): Permissions {
  const role = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
  return role ? role.permissions : { ...RESTRICTED_PERMISSIONS };
}
