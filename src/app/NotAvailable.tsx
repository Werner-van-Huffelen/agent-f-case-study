import { Button, EmptyState } from '../components';
import { useProfile, useT } from '../profile';
import { useRole } from './AppState';
import { useNavigator } from './Navigation';
import { ScreenHeader } from './ScreenHeader';
import { VIEW_TITLE_KEYS, roleIdToWords } from './titles';

/** What a role sees on a screen its view doesn't include: a calm message and the way to another role (F11, F14). */
export function NotAvailable() {
  const t = useT();
  const profile = useProfile();
  const { role } = useRole();
  const { go, view } = useNavigator();
  const definition = role !== null && Object.prototype.hasOwnProperty.call(profile.roles, role) ? profile.roles[role] : undefined;
  const roleName = definition ? t(definition.nameKey) : roleIdToWords(role ?? '');
  return (
    <>
      <ScreenHeader title={t(VIEW_TITLE_KEYS[view])} />
      <EmptyState
        title={t('shell.noaccess.title')}
        description={t('shell.noaccess.description', { role: roleName })}
        action={
          <Button hierarchy="secondary" onClick={() => go('welcome')}>
            {t('shell.switchRole')}
          </Button>
        }
      />
    </>
  );
}
