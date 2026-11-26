import { Alert } from '../components';
import { useProfile, useProfileNotice, useT } from '../profile';

/** Shown when the address asked for a customer that isn't set up (`?customer=<id>`) and the default is shown instead. */
export function ProfileNoticeAlert() {
  const t = useT();
  const profile = useProfile();
  const notice = useProfileNotice();
  if (!notice) return null;
  return (
    <Alert variant="warning" title={t('shell.fallback.title', { id: notice.requestedId })}>
      {t('shell.fallback.description', { customer: profile.displayName ?? profile.id })}
    </Alert>
  );
}
