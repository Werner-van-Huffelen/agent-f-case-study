import { Badge, Button, Icon } from '../../components';
import { useApp, useNavigator, usePermissions, useT } from '../../app';
import { useDate } from '../books/shared/parts';
import './source.css';

/**
 * Where the bank transactions come from (decision 223): the statements so far came in as a file; once the bank
 * is connected (in the onboarding or the settings, decision 217), new ones come from it. Simulated, marked Demo.
 * Whoever may sign off can connect from here; it opens the settings, where the connection lives.
 */
export function BankSource() {
  const t = useT();
  const date = useDate();
  const { state } = useApp();
  const { go } = useNavigator();
  const permissions = usePermissions();
  const connection = state.bankConnection;
  return (
    <p className="ds-bank-source">
      <Icon name={connection ? 'bank' : 'file-02'} size={14} />
      {connection ? (
        <>
          {t('books.bank.source.connected', { method: t(`handover.before.bank.method.${connection.method}`), date: date(connection.at) })}
          <Badge size="sm" color="gray">{t('handover.before.demo')}</Badge>
        </>
      ) : (
        <>
          {t('books.bank.source.file')}
          {permissions.canSignOff && !state.signedOff && (
            <Button hierarchy="link-color" size="sm" onClick={() => go('settings')}>{t('books.bank.source.connect')}</Button>
          )}
        </>
      )}
    </p>
  );
}
