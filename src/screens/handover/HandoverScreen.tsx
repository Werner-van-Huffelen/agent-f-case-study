import { useMemo, useState } from 'react';
import { Alert, Amount, Badge, Button, Checkbox, Disclosure, Modal, TextareaField } from '../../components';
import type { BadgeColor } from '../../components';
import { useT, useProfile } from '../../profile';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { hasString } from '../../app/titles';
import { titleParams } from '../decisions/model';
import { toCents } from '../../data/money';
import { useCompanyDetails } from '../company/CompanyDetails';
import { BeforeHandover } from './BeforeHandover';
import './handover.css';

type CheckStatus = 'done' | 'open' | 'wait' | 'read';
const BADGE_COLOR: Record<CheckStatus, BadgeColor> = { done: 'success', open: 'warning', wait: 'gray', read: 'gray' };

/**
 * F10, step 5: a short checklist and the sign-off itself. What the person is signing waits behind a
 * disclosure. Sign-off is the screen's one cta and it never blocks (decision 89): open Do now and tax
 * questions show as open in the list. The confirm dialog (decision 123) carries the invite of the tax advisor
 * (decision 124): a checkbox, on by default. The store enforces that nothing changes afterwards.
 */
export function HandoverScreen() {
  const t = useT();
  const profile = useProfile();
  const { books, groups, findings } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { go, openPanel } = useNavigator();
  const counts = useOpenCounts();

  /** A string with a count, in the singular where the profile has words for it. */
  const counted = (key: string, count: number): string => t(count === 1 && hasString(profile, `${key}.one`) ? `${key}.one` : key, { count });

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
  // Tax questions that aren't Do now: the Do now ones have their own line, so no question counts twice.
  const taxOpen = taxGroups.reduce((n, e) => n + e.group.questions.filter((q) => q.label !== 'doNow' && isOpen(q.decisionId)).length, 0);
  // Where the warning's link goes: the first open Do now question, else the first open tax group.
  const firstOpenGroupId = doNow.firstGroupId ?? taxGroups[0]?.group.id ?? null;
  // Neither Do now nor tax: those two have their own lines, so a question never counts twice.
  const otherOpen = groups
    .filter((g) => g.tier !== 'tax')
    .reduce((n, g) => n + g.questions.filter((q) => q.label !== 'doNow' && isOpen(q.decisionId)).length, 0);

  const nameOfRole = (roleId: string): string => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
    return definition ? t(definition.nameKey) : roleId;
  };
  const users = books.summary.customer.users;
  const signer = Object.entries(profile.roles).find(([, definition]) => definition.permissions.canSignOff)?.[0];
  // The roles that read the books without deciding anything: the ones the sign-off can invite.
  const readers = Object.entries(profile.roles)
    .filter(([, definition]) => definition.permissions.view === 'books' && !definition.permissions.canDecide)
    .map(([roleId]) => roleId);
  const dateFormat = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'long' });

  const unreadFindings = findings.filter((f) => !(f.id in state.findingsRead)).length;
  const waiting = Object.keys(state.waiting).filter((id) => isOpen(id)).length;
  // Do now questions that only wait for a customer's reply: said once, in the tick, not twice (decision 169).
  const doNowWaiting = groups.flatMap((g) => g.questions).filter((q) => q.label === 'doNow' && isOpen(q.decisionId) && q.decisionId in state.waiting).length;
  const allDoNowWaiting = doNow.count > 0 && doNowWaiting === doNow.count;
  const otherWaiting = waiting - doNowWaiting;
  // The people behind the roles: the company details the finance lead confirmed, else the profile's team.
  const people = useCompanyDetails().people;
  const personOf = (roleId: string) => people[roleId];

  const checks: { key: string; status: CheckStatus; text: string }[] = [
    {
      key: 'balance',
      status: books.summary.balance_check.balanced ? 'done' : 'open',
      text: t(books.summary.balance_check.balanced ? 'handover.check.balance.done' : 'handover.check.balance.failed'),
    },
    {
      key: 'doNow',
      status: doNow.count === 0 ? 'done' : 'open',
      text: doNow.count === 0 ? t('handover.check.doNow.done') : counted('handover.check.doNow.open', doNow.count),
    },
    {
      key: 'tax',
      status: taxOpen === 0 ? 'done' : 'open',
      text: taxOpen === 0 ? t('handover.check.tax.done') : counted('handover.check.tax.open', taxOpen),
    },
    {
      key: 'other',
      status: otherOpen === 0 ? 'done' : 'open',
      text: otherOpen === 0 ? t('handover.check.other.done') : counted('handover.check.other.open', otherOpen),
    },
    {
      key: 'findings',
      // A finding counts until the finance lead marked it read (decision 175).
      status: unreadFindings === 0 ? 'done' : 'read',
      text: findings.length === 0 ? t('handover.check.findings.none') : unreadFindings === 0 ? t('handover.check.findings.allRead') : counted('handover.check.findings.some', unreadFindings),
    },
  ];

  // What is handed over: the records and how many questions have an answer.
  const nf = new Intl.NumberFormat(profile.locale);
  const totalQuestions = groups.reduce((sum, g) => sum + g.questions.length, 0);
  const answered = totalQuestions - counts.total;
  const records: { key: string; count: number; note?: string }[] = [
    { key: 'invoices', count: books.invoices.length },
    { key: 'customers', count: books.partners.filter((p) => p.type === 'customer').length },
    { key: 'suppliers', count: books.partners.filter((p) => p.type === 'supplier').length },
    { key: 'transactions', count: books.summary.counts.bank_transactions_loaded, note: t('handover.handing.matched', { matched: nf.format(books.summary.counts.bank_transactions_matched) }) },
    { key: 'accounts', count: books.accounts.length },
  ];
  const signedOff = state.signedOff;
  const signedBy = signedOff ? (personOf(signedOff.by)?.name ?? users.find((user) => user.role === signedOff.by)?.name ?? nameOfRole(signedOff.by)) : '';
  // The engine's users carry no person names, only the role: say the role once.
  const signedRole = signedOff ? nameOfRole(signedOff.by) : '';
  const { invoices_loaded, bank_transactions_matched, bank_transactions_loaded } = books.summary.counts;

  // Signing off locks every answer for good, so it asks first (decision 123).
  const [confirming, setConfirming] = useState(false);
  // Who is invited with the sign-off: everyone who could be, until the person takes one off.
  const [invite, setInvite] = useState<string[]>(readers);
  const [note, setNote] = useState('');
  // With a Do now question open, signing off is a deliberate choice: the box must be ticked (decision 175).
  const [understood, setUnderstood] = useState(false);
  const askToSignOff = () => {
    setInvite(readers);
    setUnderstood(false);
    setConfirming(true);
  };
  const signOff = () => {
    setConfirming(false);
    actions.signOff(invite, note);
    actions.completeStep(5);
  };
  const invitedRoles = Object.keys(state.invited);
  // The people invited, by name where the company details have one (decision 169).
  const invitedPeople = invitedRoles.map((roleId) => personOf(roleId)?.name);
  const invitedNames = new Intl.ListFormat(profile.locale, { style: 'long', type: 'conjunction' }).format(
    invitedRoles.map((roleId, i) => invitedPeople[i] ?? t('handover.signoff.done.theRole', { role: nameOfRole(roleId).toLocaleLowerCase(profile.locale) })),
  );

  return (
    <>
    <ScreenHeader
      title={t('handover.title')}
      subtitle={t(signedOff ? 'handover.lead.signed' : 'handover.lead')}
      actions={
        permissions.canSignOff && !signedOff ? (
          <Button hierarchy={doNow.count === 0 ? 'cta' : 'secondary'} size="sm" onClick={askToSignOff}>
            {t('handover.signoff.button')}
          </Button>
        ) : undefined
      }
    />
    <Modal
      open={confirming}
      onCancel={() => setConfirming(false)}
      onConfirm={signOff}
      title={t('handover.confirm.title')}
      description={counts.total === 0 ? t('handover.confirm.body') : t('handover.confirm.bodyOpen', { count: counts.total })}
      confirmLabel={t('handover.confirm.yes')}
      cancelLabel={t('handover.confirm.no')}
      confirmDisabled={doNow.count > 0 && !understood}
    >
      {doNow.count > 0 && (
        <div className="ds-handover__warning">
          <Checkbox
            checked={understood}
            onCheckedChange={setUnderstood}
            label={counted(allDoNowWaiting ? 'handover.confirm.doNow.waiting' : 'handover.confirm.doNow', doNow.count)}
          />
        </div>
      )}
      {(allDoNowWaiting ? otherWaiting : waiting) > 0 && <p className="ds-handover__note">{counted('handover.confirm.waiting', allDoNowWaiting ? otherWaiting : waiting)}</p>}
      {readers.length > 0 && (
        <div className="ds-handover__invites">
          {readers.map((roleId) => {
            const person = personOf(roleId);
            return (
              <Checkbox
                key={roleId}
                checked={invite.includes(roleId)}
                onCheckedChange={(checked) => setInvite((now) => (checked ? [...now, roleId] : now.filter((other) => other !== roleId)))}
                label={
                  person
                    ? t('handover.confirm.invite.person', { name: person.name, email: person.email })
                    : t('handover.confirm.invite', { role: nameOfRole(roleId).toLocaleLowerCase(profile.locale) })
                }
              />
            );
          })}
          {invite.length > 0 && (
            <TextareaField
              label={t('handover.confirm.note', { name: personOf(invite[0])?.name.split(' ')[0] ?? nameOfRole(invite[0]) })}
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          )}
        </div>
      )}
    </Modal>
    <div className="ds-handover">

      {signedOff && (
        <Alert variant="success" title={t('handover.signoff.done.title')}>
          {t(signedBy === signedRole ? 'handover.signoff.done.bodyRole' : 'handover.signoff.done.body', {
            name: signedBy,
            role: signedRole,
            date: dateFormat.format(new Date(signedOff.at)),
          })}{' '}
          {/* Ready for the VAT return only when nothing is open; otherwise say what stays provisional (decision 126). */}
          {counts.total === 0 ? t('handover.signoff.done.ready') : counted('handover.signoff.done.open', counts.total)}
          {invitedRoles.length > 0 && (
            <>
              {' '}
              {t(invitedRoles.length === 1 ? 'handover.signoff.done.invited.one' : 'handover.signoff.done.invited', { roles: invitedNames })}
            </>
          )}
        </Alert>
      )}

      {signedOff && (
        <section className="ds-handover__section" aria-labelledby="ds-handover-next">
          <h2 id="ds-handover-next" className="ds-handover__heading">{t('handover.next.title')}</h2>
          <ul className="ds-handover__next">
            {invitedRoles.map((roleId) => (
              <li key={roleId}>{t('handover.next.invited', { name: personOf(roleId)?.name ?? nameOfRole(roleId) })}</li>
            ))}
            {counts.total > 0 && <li>{counted('handover.next.open', counts.total)}</li>}
            {waiting > 0 && <li>{counted('handover.next.waiting', waiting)}</li>}
            {invitedRoles.map((roleId) => state.invited[roleId].note && <li key={`${roleId}-note`}>{t('handover.next.note', { note: state.invited[roleId].note ?? '' })}</li>)}
          </ul>
        </section>
      )}

      {/* What is handed over (decision 197): the records that came over, the figures they add up to and how many
          questions have an answer, so the person sees what they sign for before the checklist. */}
      <section className="ds-handover__card ds-handover__handing" aria-labelledby="ds-handover-handing">
        <h2 id="ds-handover-handing" className="ds-handover__card-title">{t('handover.handing.title')}</h2>
        <div className="ds-handover__band">
          <h3 className="ds-handover__band-title">{t('handover.handing.records')}</h3>
          <ul className="ds-handover__stats">
            {records.map((r) => (
              <li key={r.key} className="ds-handover__stat">
                <span className="ds-handover__stat-value">{nf.format(r.count)}</span>
                <span className="ds-handover__stat-label">{t(`onboarding.records.${r.key}`)}</span>
                {r.note && <span className="ds-handover__stat-note">{r.note}</span>}
              </li>
            ))}
          </ul>
        </div>
        <div className="ds-handover__band">
          <h3 className="ds-handover__band-title">{t('handover.handing.figures')}</h3>
          <ul className="ds-handover__stats">
            <li className="ds-handover__stat">
              <span className="ds-handover__stat-value"><Amount cents={toCents(books.summary.balance_check.debits_eur)} currency={books.baseCurrency} locale={profile.locale} align="start" onOpen={() => openPanel({ type: 'lineage', target: { kind: 'total', id: 'balanceDebits' } })} /></span>
              <span className="ds-handover__stat-label">{t('handover.handing.balance')}</span>
              {books.summary.balance_check.balanced && <Badge size="sm" color="success">{t('arrival.key.balanced')}</Badge>}
            </li>
            <li className="ds-handover__stat">
              <span className="ds-handover__stat-value"><Amount cents={books.openItems.receivables} currency={books.baseCurrency} locale={profile.locale} align="start" onOpen={() => openPanel({ type: 'lineage', target: { kind: 'total', id: 'openReceivables' } })} /></span>
              <span className="ds-handover__stat-label">{t('home.figure.receivables')}</span>
              {counts.total > 0 && <Badge size="sm" color="warning">{t('home.figure.receivables.provisional')}</Badge>}
            </li>
            <li className="ds-handover__stat">
              <span className="ds-handover__stat-value"><Amount cents={books.openItems.payables} currency={books.baseCurrency} locale={profile.locale} align="start" onOpen={() => openPanel({ type: 'lineage', target: { kind: 'total', id: 'openPayables' } })} /></span>
              <span className="ds-handover__stat-label">{t('home.figure.payables')}</span>
            </li>
            <li className="ds-handover__stat">
              <span className="ds-handover__stat-value">{t('handover.handing.answeredValue', { done: nf.format(answered), total: nf.format(totalQuestions) })}</span>
              <span className="ds-handover__stat-label">{t('handover.handing.answered')}</span>
              <progress className="ds-handover__progress" value={answered} max={totalQuestions} aria-label={t('handover.handing.answered')} />
            </li>
          </ul>
        </div>
      </section>

      {/* The checklist as one card (UI refactor, decision 175): a title, one row per check with its status on the
          right, and a footer with the way to the first open question and what signing means. */}
      <section className="ds-handover__card" aria-labelledby="ds-handover-ready">
        <h2 id="ds-handover-ready" className="ds-handover__card-title">{t('handover.ready.heading')}</h2>
        <ul className="ds-handover__checks">
          {checks.map((check) => (
            <li key={check.key} className={`ds-handover__check ds-handover__check--${check.status}`}>
              <span className="ds-handover__check-text">{check.text}</span>
              <Badge type="pill-color" size="sm" color={BADGE_COLOR[check.status]}>
                {t(`handover.check.status.${check.status}`)}
              </Badge>
            </li>
          ))}
        </ul>
        {!signedOff && permissions.canSignOff && (
          <div className="ds-handover__card-foot">
            <p className="ds-handover__note">{t('handover.signoff.note')}</p>
            {firstOpenGroupId && (
              <Button hierarchy="secondary" size="sm" onClick={() => go('decisions', { groupId: firstOpenGroupId })}>
                {/* Finish the open questions (decision 193): the review opens at the first one. */}
                {t(doNow.count + taxOpen + otherOpen === 1 ? 'handover.signoff.open.link.one' : 'handover.signoff.open.link')}
              </Button>
            )}
          </div>
        )}
      </section>

      {/* Before you hand over (decision 201): bank balance, VAT of filed months, opening balances, tax settings. */}
      {(permissions.canSignOff || signedOff) && <BeforeHandover />}

      {!signedOff && !permissions.canSignOff && (
        <Alert variant="info" title={t('handover.signoff.readonly.title', { role: signer ? nameOfRole(signer).toLocaleLowerCase(profile.locale) : '' })} />
      )}

      <Disclosure label={t('handover.summary.heading')}>
        <div className="ds-handover__summary">
          <p className="ds-handover__line">{t(counts.total === 0 ? 'handover.summary.endState' : signedOff ? 'handover.summary.endStateOpen.signed' : 'handover.summary.endStateOpen')}</p>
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
          <p className="ds-handover__line">
            {t('handover.summary.engine.body', { invoices: invoices_loaded, matched: bank_transactions_matched, transactions: bank_transactions_loaded })}
          </p>
          <p className="ds-handover__line">
            {Object.keys(decided).length === 0
              ? t('handover.summary.people.none')
              : counted(signedOff ? 'handover.summary.people.signed' : 'handover.summary.people.some', Object.keys(decided).length)}
          </p>
          {openGroups.length > 0 && (
            <ul className="ds-handover__open">
              {openGroups.map(({ group, open }) => (
                <li key={group.id}>{t('handover.summary.open.item', { title: t(group.titleKey, titleParams(books, group)), count: open })}</li>
              ))}
            </ul>
          )}
        </div>
      </Disclosure>
    </div>
    </>
  );
}
