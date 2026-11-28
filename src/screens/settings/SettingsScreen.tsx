import { useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { BANK_METHODS, MAIL_PROVIDERS, MAIL_SCOPES } from '../../app/state';
import type { BankMethod, CompanyDetails, MailProvider, MailScope } from '../../app/state';
import type { Language } from '../../profile';
import { Badge, Button, ButtonGroup, Checkbox, Icon, InputField, Select, Tabs } from '../../components';
import { useProfile, useT } from '../../profile';
import { useCompanyDetails } from '../company/CompanyDetails';
import { roleNameOf } from '../home/roles';
import { PlaidFlow } from './PlaidFlow';
import './settings.css';

/**
 * Settings (decision 218): the company details with the UI language, and the accounts Agent F reads from:
 * the mailbox (replies, invoices, statements) and the bank (statement balances). Both connections are
 * simulated, as in the onboarding and the hand-over; nothing is connected or read in this version.
 */
export function SettingsScreen() {
  const t = useT();
  // Two pages under Settings (decision 219): the company, and the connections Agent F reads from.
  const [page, setPage] = useState<'company' | 'connections'>(() => (window.location.hash.endsWith('/connections') ? 'connections' : 'company'));
  return (
    <>
      <ScreenHeader
        noSearch
        title={t('settings.title')}
        titleId="ds-settings-title"
        subtitle={t(page === 'company' ? 'settings.lead.company' : 'settings.lead.connections')}
        tabs={
          <Tabs
            ariaLabel={t('settings.pages')}
            items={[
              { key: 'company', label: t('settings.page.company') },
              { key: 'connections', label: t('settings.page.connections') },
            ]}
            value={page}
            onChange={(key) => setPage(key as 'company' | 'connections')}
          />
        }
      />
      <section className="ds-settings" aria-labelledby="ds-settings-title">
        {page === 'company' ? (
          <CompanySettings />
        ) : (
          <>
            <Row title={t('settings.mail.title')} description={t('settings.mail.about')}>
              <ul className="ds-settings__rows"><MailRow /></ul>
            </Row>
            <Row title={t('settings.bank.title')} description={t('settings.bank.about')}>
              <ul className="ds-settings__rows"><BankRow /></ul>
            </Row>
          </>
        )}
      </section>
    </>
  );
}

/** One settings section: what it is on the left, the fields on the right, a hairline between sections. */
function Row({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  const id = `ds-settings-${title.toLocaleLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
  return (
    <section className="ds-settings__section" aria-labelledby={id}>
      <div className="ds-settings__about">
        <h2 id={id} className="ds-settings__section-title">{title}</h2>
        <p className="ds-settings__muted">{description}</p>
      </div>
      <div className="ds-settings__fields">{children}</div>
    </section>
  );
}

const CURRENCIES = ['EUR', 'USD', 'CHF', 'GBP'];
/** People added in Settings are kept under `role#n`, so a role can have more than one person (decision 230). */
const roleOfKey = (key: string) => key.split('#')[0];
const isAdded = (key: string) => key.includes('#');

/**
 * The company page (decision 220): the company and its currency, the language, and the people, each a
 * section with its fields. Changes wait in a draft; the bar at the bottom saves or discards them. The
 * language switches the app straight away, as a language setting does.
 */
function CompanySettings() {
  const t = useT();
  const profile = useProfile();
  const { company, books } = useAppData();
  const { state, actions } = useApp();
  const { canDecide, canSeeContactDetails } = usePermissions();
  const saved = useCompanyDetails();
  const base = books.summary.customer.base_currency;
  const initial = useMemo<Omit<CompanyDetails, 'savedAt'>>(() => ({ currency: saved.currency, people: saved.people }), [saved.currency, saved.people]);
  const [draft, setDraft] = useState(initial);
  const [justSaved, setJustSaved] = useState(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const valid = Object.values(draft.people).every((p) => p.name.trim() !== '' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()));
  const language: Language = state.language ?? (profile.language as Language);
  const roleIds = Object.keys(profile.roles);
  const [newRole, setNewRole] = useState(roleIds.find((r) => r === 'tax_advisor') ?? roleIds[0] ?? '');
  const addPerson = () => {
    setJustSaved(false);
    setDraft((d) => {
      let n = 1;
      while (`${newRole}#${n}` in d.people) n += 1;
      return { ...d, people: { ...d.people, [`${newRole}#${n}`]: { name: '', email: '' } } };
    });
  };
  const removePerson = (key: string) => {
    setJustSaved(false);
    setDraft((d) => {
      const people = { ...d.people };
      delete people[key];
      return { ...d, people };
    });
  };
  const setPerson = (role: string, field: 'name' | 'email', value: string) => {
    setJustSaved(false);
    setDraft((d) => ({ ...d, people: { ...d.people, [role]: { ...d.people[role], [field]: value } } }));
  };
  return (
    <>
      <Row title={t('settings.company.section')} description={t('settings.company.about')}>
        <InputField label={t('company.name')} value={company} disabled hintText={t('settings.company.nameHint')} />
        <Select
          label={t('company.currency')}
          options={CURRENCIES.map((c) => ({ key: c, label: c }))}
          value={draft.currency}
          onChange={(currency) => { setJustSaved(false); setDraft((d) => ({ ...d, currency })); }}
          hintText={draft.currency !== base ? t('company.currency.hint', { base }) : undefined}
        />
      </Row>
      <Row title={t('company.language')} description={t('settings.language.about')}>
        <ButtonGroup
          items={[{ key: 'en', label: t('company.language.en') }, { key: 'de', label: t('company.language.de') }]}
          value={language}
          onChange={(key) => actions.setLanguage(key as Language)}
        />
      </Row>
      <Row title={t('settings.people.section')} description={t('settings.people.about')}>
        <ul className="ds-settings__people">
          {Object.entries(draft.people).map(([role, person]) => (
            <li key={role} className="ds-settings__person">
              <span className="ds-settings__avatar" aria-hidden="true">{person.name.trim().slice(0, 1) || '?'}</span>
              <div className="ds-settings__person-body">
                <span className="ds-settings__role">
                  <Badge size="sm" color="gray">{roleNameOf(profile, t, roleOfKey(role))}</Badge>
                  {role === state.role && <span className="ds-settings__muted">{t('company.you')}</span>}
                  {isAdded(role) && canDecide && (
                    <Button hierarchy="link-gray" size="sm" className="ds-settings__remove" onClick={() => removePerson(role)}>{t('settings.people.remove')}</Button>
                  )}
                </span>
                <div className="ds-settings__person-fields">
                  <InputField size="sm" label={t('company.person.name')} value={person.name} disabled={!canDecide} onChange={(e) => setPerson(role, 'name', e.target.value)} />
                  {canSeeContactDetails && (
                    <InputField size="sm" label={t('company.person.email')} htmlType="email" value={person.email} disabled={!canDecide} onChange={(e) => setPerson(role, 'email', e.target.value)} />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
        {canDecide && (
          <div className="ds-settings__add">
            <Select label={t('settings.people.role')} options={roleIds.map((r) => ({ key: r, label: roleNameOf(profile, t, r) }))} value={newRole} onChange={setNewRole} />
            <Button hierarchy="secondary" size="sm" iconLeading={<Icon name="plus" size={16} />} onClick={addPerson}>{t('settings.people.add')}</Button>
          </div>
        )}
        <p className="ds-settings__muted">{t('settings.people.invite')}</p>
      </Row>
      {canDecide && (
        <div className="ds-settings__bar">
          <span className="ds-settings__muted">{dirty ? t('settings.unsaved') : justSaved ? t('settings.saved') : ''}</span>
          <Button hierarchy="secondary" size="sm" disabled={!dirty} onClick={() => setDraft(initial)}>{t('company.cancel')}</Button>
          <Button
            hierarchy="primary"
            size="sm"
            disabled={!dirty || !valid}
            onClick={() => {
              actions.saveCompany(draft);
              setJustSaved(true);
            }}
          >
            {t('settings.save')}
          </Button>
        </div>
      )}
    </>
  );
}

function MailRow() {
  const t = useT();
  const { state, actions } = useApp();
  const { canDecide } = usePermissions();
  const mail = state.mail;
  const [open, setOpen] = useState(false);
  const [provider, setProvider] = useState<MailProvider | null>(mail?.provider ?? null);
  const [scopes, setScopes] = useState<MailScope[]>(mail?.scopes ?? ['replies', 'invoices']);
  const toggle = (scope: MailScope, on: boolean) => setScopes((now) => (on ? [...now.filter((x) => x !== scope), scope] : now.filter((x) => x !== scope)));
  return (
    <li className="ds-settings__row">
      <div className="ds-settings__row-head">
        <span className="ds-settings__icon" aria-hidden="true"><Icon name="mail-01" size={18} /></span>
        <span className="ds-settings__row-text">
          <span className="ds-settings__muted">
            {mail ? t('settings.mail.connected', { provider: t(`onboarding.email.provider.${mail.provider}`), scopes: mail.scopes.map((s) => t(`onboarding.email.scope.${s}`)).join(', ') }) : t('settings.mail.none')}
          </span>
        </span>
        <Badge size="sm" color={mail ? 'success' : 'gray'}>{t(mail ? 'settings.connected' : 'settings.notConnected')}</Badge>
        {canDecide && !open && (
          mail ? (
            <>
              <Button hierarchy="link-gray" size="sm" onClick={() => setOpen(true)}>{t('settings.change')}</Button>
              <Button hierarchy="link-gray" size="sm" onClick={() => actions.connectMail(null)}>{t('settings.disconnect')}</Button>
            </>
          ) : (
            <Button hierarchy="secondary" size="sm" onClick={() => setOpen(true)}>{t('settings.connect')}</Button>
          )
        )}
      </div>
      {open && (
        <div className="ds-settings__picker">
          <div className="ds-settings__choices" role="radiogroup" aria-label={t('onboarding.email.provider')}>
            {MAIL_PROVIDERS.map((key) => (
              <button key={key} type="button" role="radio" aria-checked={provider === key} className="ds-settings__choice" onClick={() => setProvider(key)}>
                <span className="ds-settings__strong">{t(`onboarding.email.provider.${key}`)}</span>
                <span className="ds-settings__muted">{t(`onboarding.email.provider.${key}.note`)}</span>
              </button>
            ))}
          </div>
          <fieldset className="ds-settings__scopes">
            <legend className="ds-settings__strong">{t('onboarding.email.scopes')}</legend>
            {MAIL_SCOPES.map((scope) => (
              <Checkbox key={scope} size="sm" checked={scopes.includes(scope)} onCheckedChange={(on) => toggle(scope, on)} label={t(`onboarding.email.scope.${scope}`)} />
            ))}
          </fieldset>
          <div className="ds-settings__actions">
            <Button
              hierarchy="primary"
              size="sm"
              disabled={provider === null || scopes.length === 0}
              onClick={() => {
                if (provider === null) return;
                actions.connectMail({ provider, scopes: MAIL_SCOPES.filter((x) => scopes.includes(x)) });
                setOpen(false);
              }}
            >
              {provider ? t('onboarding.email.connect', { provider: t(`onboarding.email.provider.${provider}`) }) : t('onboarding.email.connect.pick')}
            </Button>
            <Button hierarchy="link-gray" size="sm" onClick={() => setOpen(false)}>{t('company.cancel')}</Button>
          </div>
          <p className="ds-settings__muted">{t('onboarding.email.demo')}</p>
        </div>
      )}
    </li>
  );
}

function BankRow() {
  const t = useT();
  const { state, actions } = useApp();
  const { canSignOff } = usePermissions();
  const bank = state.bankConnection;
  const editable = canSignOff && state.signedOff === null;
  const [open, setOpen] = useState(false);
  const [method, setMethod] = useState<BankMethod | null>(bank?.method ?? null);
  const [plaid, setPlaid] = useState(false);
  return (
    <li className="ds-settings__row">
      <div className="ds-settings__row-head">
        <span className="ds-settings__icon" aria-hidden="true"><Icon name="bank" size={18} /></span>
        <span className="ds-settings__row-text">
          <span className="ds-settings__muted">
            {bank?.bank && bank.account
              ? t('settings.bank.plaid', { bank: bank.bank, account: bank.account })
              : bank
                ? t('settings.bank.connected', { method: t(`handover.before.bank.method.${bank.method}`) })
                : t('settings.bank.none')}
          </span>
        </span>
        <Badge size="sm" color={bank ? 'success' : 'gray'}>{t(bank ? 'settings.connected' : 'settings.notConnected')}</Badge>
        {editable && !open && (
          bank ? (
            <Button hierarchy="link-gray" size="sm" onClick={() => actions.connectBank(null)}>{t('settings.disconnect')}</Button>
          ) : (
            <Button hierarchy="secondary" size="sm" onClick={() => setOpen(true)}>{t('settings.connect')}</Button>
          )
        )}
      </div>
      {open && (
        <div className="ds-settings__picker">
          <div className="ds-settings__choices" role="radiogroup" aria-label={t('settings.bank.title')}>
            {BANK_METHODS.map((key) => (
              <button key={key} type="button" role="radio" aria-checked={method === key} className="ds-settings__choice" onClick={() => setMethod(key)}>
                <span className="ds-settings__strong">{t(`handover.before.bank.method.${key}`)}</span>
                <span className="ds-settings__muted">{t(`onboarding.bank.method.${key}.note`)}</span>
              </button>
            ))}
          </div>
          <div className="ds-settings__actions">
            <Button
              hierarchy="primary"
              size="sm"
              disabled={method === null}
              onClick={() => {
                if (method === null) return;
                // Online banking goes through the demo Plaid flow first (decision 229).
                if (method === 'online') {
                  setPlaid(true);
                  return;
                }
                actions.connectBank(method);
                setOpen(false);
              }}
            >
              {t('settings.connect')}
            </Button>
            <Button hierarchy="link-gray" size="sm" onClick={() => setOpen(false)}>{t('company.cancel')}</Button>
          </div>
          <p className="ds-settings__muted">{t('settings.bank.demo')}</p>
        </div>
      )}
      <PlaidFlow
        open={plaid}
        onClose={() => setPlaid(false)}
        onConnected={(details) => {
          actions.connectBank('online', details);
          setPlaid(false);
          setOpen(false);
        }}
      />
    </li>
  );
}
