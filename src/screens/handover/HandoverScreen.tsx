import { useMemo, useState } from 'react';
import { Alert, Amount, Badge, Button, EmptyState } from '../../components';
import type { BadgeColor } from '../../components';
import { useT, useProfile } from '../../profile';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import './handover.css';

type CheckStatus = 'done' | 'open' | 'info';
const BADGE_COLOR: Record<CheckStatus, BadgeColor> = { done: 'success', open: 'warning', info: 'gray' };

/**
 * F10, step 5: where you stand, who could be invited, the sign-off summary and the sign-off itself.
 * Sign-off is the screen's one cta and it never blocks (decision #89): open Do now and tax questions are
 * listed with a calm warning above it. The store enforces that nothing changes afterwards.
 */
export function HandoverScreen() {
  const t = useT();
  const profile = useProfile();
  const { books, groups, findings } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { go, openPanel } = useNavigator();
  const counts = useOpenCounts();
  const [invited, setInvited] = useState<string | null>(null);

  const decided = state.decisions;
  const isOpen = (id: string) => !(id in decided);

  // Open questions that are Do now, and the first group that holds one.
  const doNow = useMemo(() => {
    const open = groups.flatMap((g) => g.questions.filter((q) => q.label === 'doNow' && isOpen(q.decisionId)).map(() => g.id));
    return { count: open.length, firstGroupId: open[0] ?? null };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groups, decided]);

  const openGroups = useMemo(
    () =>
      groups
        .map((g) => ({ group: g, open: g.decisionIds.filter(isOpen).length }))
        .filter((entry) => entry.open > 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [groups, decided],
  );
  const taxGroups = openGroups.filter((e) => e.group.tier === 'tax');
  const taxOpen = taxGroups.reduce((n, e) => n + e.open, 0);
  // Where the warning's link goes: the first open Do now question, else the first open tax group.
  const firstOpenGroupId = doNow.firstGroupId ?? taxGroups[0]?.group.id ?? null;
  const otherOpen = counts.total - doNow.count;

  const nameOfRole = (roleId: string): string => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
    return definition ? t(definition.nameKey) : roleId;
  };
  const users = books.summary.customer.users;
  const signer = Object.entries(profile.roles).find(([, definition]) => definition.permissions.canSignOff)?.[0];
  const readers = users.filter((user) => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, user.role) ? profile.roles[user.role] : undefined;
    return definition !== undefined && definition.permissions.view === 'books' && !definition.permissions.canDecide;
  });
  const dateFormat = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'long' });

  const checks: { key: string; status: CheckStatus; text: string }[] = [
    {
      key: 'balance',
      status: books.summary.balance_check.balanced ? 'done' : 'open',
      text: t(books.summary.balance_check.balanced ? 'handover.check.balance.done' : 'handover.check.balance.failed'),
    },
    {
      key: 'doNow',
      status: doNow.count === 0 ? 'done' : 'open',
      text: doNow.count === 0 ? t('handover.check.doNow.done') : t('handover.check.doNow.open', { count: doNow.count }),
    },
    {
      key: 'tax',
      status: taxOpen === 0 ? 'done' : 'open',
      text: taxOpen === 0 ? t('handover.check.tax.done') : t('handover.check.tax.open', { count: taxOpen }),
    },
    {
      key: 'other',
      status: otherOpen === 0 ? 'done' : 'info',
      text: otherOpen === 0 ? t('handover.check.other.done') : t('handover.check.other.open', { count: otherOpen }),
    },
    {
      key: 'findings',
      status: findings.length === 0 ? 'done' : 'info',
      text: findings.length === 0 ? t('handover.check.findings.none') : t('handover.check.findings.some', { count: findings.length }),
    },
  ];

  const signedOff = state.signedOff;
  const signedBy = signedOff ? (users.find((user) => user.role === signedOff.by)?.name ?? nameOfRole(signedOff.by)) : '';
  const { invoices_loaded, bank_transactions_matched, bank_transactions_loaded } = books.summary.counts;

  const signOff = () => {
    actions.signOff();
    actions.completeStep(5);
  };

  return (
    <div className="ds-handover">
      <header className="ds-handover__header">
        <h1 className="ds-handover__title">{t('handover.title')}</h1>
        <p className="ds-handover__lead">{t('handover.lead')}</p>
      </header>

      {signedOff && (
        <Alert variant="success" title={t('handover.signoff.done.title')}>
          {t('handover.signoff.done.body', { name: signedBy, role: nameOfRole(signedOff.by), date: dateFormat.format(new Date(signedOff.at)) })}
        </Alert>
      )}

      <section className="ds-handover__section" aria-labelledby="ds-handover-ready">
        <h2 id="ds-handover-ready" className="ds-handover__heading">
          {t('handover.ready.heading')}
        </h2>
        <ul className="ds-handover__checks">
          {checks.map((check) => (
            <li key={check.key} className="ds-handover__check">
              <Badge type="pill-color" size="sm" color={BADGE_COLOR[check.status]}>
                {t(`handover.check.status.${check.status}`)}
              </Badge>
              <span>{check.text}</span>
            </li>
          ))}
        </ul>
      </section>

      <section className="ds-handover__section" aria-labelledby="ds-handover-summary">
        <h2 id="ds-handover-summary" className="ds-handover__heading">
          {t('handover.summary.heading')}
        </h2>
        <p className="ds-handover__note">{t('handover.summary.endState')}</p>

        <div className="ds-handover__figure">
          <Amount
            cents={books.openItems.receivables}
            currency={books.baseCurrency}
            locale={profile.locale}
            align="start"
            state={counts.total > 0 ? 'provisional' : 'final'}
            stateLabel={counts.total > 0 ? t('handover.summary.receivables.provisional', { count: counts.total }) : undefined}
            label={t('handover.summary.receivables')}
            onOpen={() => openPanel({ type: 'lineage', target: { kind: 'total', id: 'openReceivables' } })}
          />
          <span className="ds-handover__hint">{t('handover.summary.receivables.hint')}</span>
        </div>

        <div className="ds-handover__columns">
          <div className="ds-handover__card">
            <h3 className="ds-handover__card-title">{t('handover.summary.engine.title')}</h3>
            <p>
              {t('handover.summary.engine.body', {
                invoices: invoices_loaded,
                matched: bank_transactions_matched,
                transactions: bank_transactions_loaded,
              })}
            </p>
          </div>
          <div className="ds-handover__card">
            <h3 className="ds-handover__card-title">{t('handover.summary.people.title')}</h3>
            <p>
              {Object.keys(decided).length === 0
                ? t('handover.summary.people.none')
                : t('handover.summary.people.some', { count: Object.keys(decided).length })}
            </p>
          </div>
          <div className="ds-handover__card">
            <h3 className="ds-handover__card-title">{t('handover.summary.open.title')}</h3>
            {openGroups.length === 0 ? (
              <EmptyState title={t('handover.summary.open.empty.title')} description={t('handover.summary.open.empty.description')} />
            ) : (
              <ul className="ds-handover__open">
                {openGroups.map(({ group, open }) => (
                  <li key={group.id} className="ds-handover__open-item">
                    <span className="ds-handover__open-title">{t('handover.summary.open.item', { title: t(group.titleKey, group.params), count: open })}</span>
                    <span className="ds-handover__hint">{t(group.whyKey, group.params)}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </section>

      {permissions.canSignOff && (
        <section className="ds-handover__section" aria-labelledby="ds-handover-invite">
          <h2 id="ds-handover-invite" className="ds-handover__heading">
            {t('handover.invite.heading')}
          </h2>
          {readers.length === 0 ? (
            <p className="ds-handover__note">{t('handover.invite.none')}</p>
          ) : (
            readers.map((person) => {
              const definition = profile.roles[person.role];
              return (
                <div key={`${person.role}:${person.name}`} className="ds-handover__invite">
                  <p>
                    {t('handover.invite.body', { name: person.name, role: nameOfRole(person.role), description: t(definition.descriptionKey) })}
                  </p>
                  {invited === person.name ? (
                    <p className="ds-handover__note">{t('handover.invite.sent', { name: person.name })}</p>
                  ) : (
                    <Button hierarchy="secondary" onClick={() => setInvited(person.name)}>
                      {t('handover.invite.button', { name: person.name })}
                    </Button>
                  )}
                </div>
              );
            })
          )}
        </section>
      )}

      {!signedOff && (
        <section className="ds-handover__section" aria-labelledby="ds-handover-signoff">
          <h2 id="ds-handover-signoff" className="ds-handover__heading">
            {t('handover.signoff.heading')}
          </h2>
          {permissions.canSignOff ? (
            <>
              {(doNow.count > 0 || taxOpen > 0) && (
                <Alert
                  variant="warning"
                  title={t('handover.signoff.open.title')}
                  action={
                    firstOpenGroupId ? (
                      <Button hierarchy="secondary" size="sm" onClick={() => go('decisions', { groupId: firstOpenGroupId })}>
                        {t('handover.signoff.open.link')}
                      </Button>
                    ) : undefined
                  }
                >
                  <p>{t('handover.signoff.open.body')}</p>
                  <ul className="ds-handover__warning-list">
                    {doNow.count > 0 && <li>{t('handover.check.doNow.open', { count: doNow.count })}</li>}
                    {taxOpen > 0 && <li>{t('handover.check.tax.open', { count: taxOpen })}</li>}
                  </ul>
                </Alert>
              )}
              <p className="ds-handover__note">{t('handover.signoff.note')}</p>
              <div>
                <Button hierarchy="cta" onClick={signOff}>
                  {t('handover.signoff.button')}
                </Button>
              </div>
            </>
          ) : (
            <Alert variant="info" title={t('handover.signoff.readonly.title')}>
              {t('handover.signoff.readonly.body', { role: signer ? nameOfRole(signer) : '' })}
            </Alert>
          )}
        </section>
      )}
    </div>
  );
}
