import { roleIdToWords } from '../../app/titles';
import type { Profile } from '../../profile';

/** A role's name in the profile's words, or the id written out when the profile doesn't know it. */
export function roleNameOf(profile: Profile, t: (key: string) => string, roleId: string): string {
  const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
  return definition ? t(definition.nameKey) : roleIdToWords(roleId);
}
