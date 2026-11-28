import { useEffect, useState } from 'react';
import { useApp, useAppData, usePermissions, useT } from '../../app';
import type { CompanyDetails } from '../../app/state';
import { Badge, Button, ButtonGroup, Icon, InputField, Select } from '../../components';
import { useProfile } from '../../profile';
import type { Language } from '../../profile';
import { roleNameOf } from '../home/roles';
import './company.css';

/** The currencies offered; the books stay in the engine's base currency whatever is picked. */
const CURRENCIES = ['EUR', 'USD', 'CHF', 'GBP'];

/** The details as they stand: what was saved, else the profile's team and the engine's currency. */
export function useCompanyDetails(): Omit<CompanyDetails, 'savedAt'> & { savedAt: string | null } {
  const profile = useProfile();
  const { state } = useApp();
  const { books } = useAppData();
  if (state.company) return state.company;
  const people: CompanyDetails['people'] = {};
  for (const member of profile.team ?? []) people[member.role] = { name: member.name, email: member.email };
  return { currency: books.summary.customer.base_currency, people, savedAt: null };
}

/**
 * The company details (decision 146): the company, its currency, the UI language and the people who use
 * the product, each with a name and an e-mail address. "Looks right" saves them as they are; "Change"
 * opens the form. The language switches the whole UI at once. Nothing in the books changes.
 * `onSaved` runs after a save (home shows the thank-you, the onboarding moves on).
 */
export function CompanyDetailsForm({
  onSaved,
  startEditing = false,
  confirmLabel,
  saveLabel,
  hideCancel = false,
  hideName = false,
  chips = false,
  onDraftChange,
}: {
  onSaved?: () => void;
  startEditing?: boolean;
  confirmLabel?: string;
  /** The save button's words in the form, e.g. "Save and continue" in the onboarding. */
  saveLabel?: string;
  /** In the onboarding the form is the step, so there is nothing to cancel back to. */
  hideCancel?: boolean;
  /** When the company's name is already shown above the form. */
  hideName?: boolean;
  /** Currency and language as rows of chips instead of a select and a switch (the onboarding, decision 148). */
  chips?: boolean;
  /** Called with the draft as it changes, so a preview beside the form can follow the typing. */
  onDraftChange?: (draft: Omit<CompanyDetails, 'savedAt'>) => void;
}) {
  const t = useT();
  const profile = useProfile();
  const { state, actions } = useApp();
  const { company, books } = useAppData();
  const { canDecide, canSeeContactDetails } = usePermissions();
  const details = useCompanyDetails();
  const [editing, setEditing] = useState(startEditing && canDecide);
  const [draft, setDraft] = useState(details);
  // One person open for editing at a time; the others stay a row with their edit button (decision 150).
  const [editingPerson, setEditingPerson] = useState<string | null>(null);
  const base = books.summary.customer.base_currency;
  const language: Language = state.language ?? profile.language;
  useEffect(() => {
    onDraftChange?.({ currency: draft.currency, people: draft.people });
  }, [draft, onDraftChange]);

  const save = (next: typeof details) => {
    actions.saveCompany({ currency: next.currency, people: next.people });
    setEditing(false);
    onSaved?.();
  };
  const setPerson = (role: string, field: 'name' | 'email', value: string) =>
    setDraft((d) => ({ ...d, people: { ...d.people, [role]: { ...d.people[role], [field]: value } } }));
  const valid = Object.values(draft.people).every((p) => p.name.trim() !== '' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()));

  const languagePicker = (
    <div className="ds-company__field">
      <span className="ds-company__label" id="ds-company-language">{t('company.language')}</span>
      <ButtonGroup
        className="ds-company__languages"
        items={[{ key: 'en', label: t('company.language.en') }, { key: 'de', label: t('company.language.de') }]}
        value={language}
        onChange={(key) => actions.setLanguage(key as Language)}
      />
    </div>
  );

  if (editing) {
    return (
      <div className="ds-company ds-company--editing">
        {!hideName && (
          <dl className="ds-company__rows">
            <div className="ds-company__row">
              <dt>{t('company.name')}</dt>
              <dd>{company}</dd>
            </div>
          </dl>
        )}
        {chips ? (
          <div className="ds-company__chip-fields">
            <ChipRow label={t('company.currency')} options={CURRENCIES.map((c) => ({ key: c, label: c }))} value={draft.currency} onChange={(currency) => setDraft((d) => ({ ...d, currency }))} hint={draft.currency !== base ? t('company.currency.hint', { base }) : undefined} />
            <ChipRow label={t('company.language')} options={[{ key: 'en', label: t('company.language.en') }, { key: 'de', label: t('company.language.de') }]} value={language} onChange={(key) => actions.setLanguage(key as Language)} />
          </div>
        ) : (
        <div className="ds-company__fields">
          <Select
            label={t('company.currency')}
            options={CURRENCIES.map((c) => ({ key: c, label: c }))}
            value={draft.currency}
            onChange={(currency) => setDraft((d) => ({ ...d, currency }))}
            hintText={draft.currency !== base ? t('company.currency.hint', { base }) : undefined}
          />
          {languagePicker}
        </div>
        )}
        <fieldset className="ds-company__people">
          <legend className="ds-company__label">{t('company.people')}</legend>
          {Object.entries(draft.people).map(([role, person]) => (
            <div key={role} className={editingPerson === role ? 'ds-company__person ds-company__person--editing' : 'ds-company__person'}>
              <div className="ds-company__person-row">
                <span className="ds-company__avatar" aria-hidden="true">{person.name.trim().slice(0, 1) || '?'}</span>
                <span className="ds-company__person-text">
                  <span className="ds-company__person-name">
                    {person.name || '…'}
                    {role === state.role && <span className="ds-company__you"> {t('company.you')}</span>}
                  </span>
                  <span className="ds-company__person-line">
                    {roleNameOf(profile, t, role)} · {person.email || '…'}
                  </span>
                </span>
                <button
                  type="button"
                  className="ds-company__edit"
                  aria-expanded={editingPerson === role}
                  aria-label={t(editingPerson === role ? 'company.person.done' : 'company.person.edit', { name: person.name || roleNameOf(profile, t, role) })}
                  onClick={() => setEditingPerson((current) => (current === role ? null : role))}
                >
                  <Icon name={editingPerson === role ? 'check' : 'edit-02'} size={16} />
                </button>
              </div>
              {editingPerson === role && (
                <div className="ds-company__person-fields">
                  <InputField label={t('company.person.name')} value={person.name} onChange={(e) => setPerson(role, 'name', e.target.value)} size="sm" />
                  <InputField label={t('company.person.email')} htmlType="email" value={person.email} onChange={(e) => setPerson(role, 'email', e.target.value)} size="sm" />
                </div>
              )}
            </div>
          ))}
        </fieldset>
        <div className="ds-company__actions">
          <Button hierarchy={saveLabel ? 'cta' : 'primary'} size={saveLabel ? 'md' : 'sm'} disabled={!valid} onClick={() => save(draft)}>
            {saveLabel ?? t('company.save')}
          </Button>
          {!hideCancel && (
            <Button hierarchy="secondary" size="sm" onClick={() => { setDraft(details); setEditing(false); }}>
              {t('company.cancel')}
            </Button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="ds-company">
      <dl className="ds-company__rows">
        <div className="ds-company__row">
          <dt>{t('company.name')}</dt>
          <dd>{company}</dd>
        </div>
        <div className="ds-company__row">
          <dt>{t('company.currency')}</dt>
          <dd>{details.currency}</dd>
        </div>
        <div className="ds-company__row">
          <dt>{t('company.language')}</dt>
          <dd>{t(`company.language.${language}`)}</dd>
        </div>
      </dl>
      <ul className="ds-company__people ds-company__people--list" aria-label={t('company.people')}>
        {Object.entries(details.people).map(([role, person]) => (
          <li key={role} className="ds-company__person">
            <div className="ds-company__person-row">
              <span className="ds-company__avatar" aria-hidden="true">{person.name.trim().slice(0, 1) || '?'}</span>
              <span className="ds-company__person-text">
                <span className="ds-company__person-name">
                  {person.name}
                  {role === state.role && <span className="ds-company__you"> {t('company.you')}</span>}
                </span>
                <span className="ds-company__person-line">
                  {roleNameOf(profile, t, role)}
                  {canSeeContactDetails && ` · ${person.email}`}
                </span>
              </span>
              {canDecide && (
                <button
                  type="button"
                  className="ds-company__edit"
                  aria-label={t('company.person.edit', { name: person.name })}
                  onClick={() => {
                    setDraft(details);
                    setEditingPerson(role);
                    setEditing(true);
                  }}
                >
                  <Icon name="edit-02" size={16} />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
      {details.savedAt && (
        <p className="ds-company__saved">
          <Badge size="sm" color="success" icon="icon-leading" iconElement={<Icon name="check" size={12} />}>{t('company.saved')}</Badge>
        </p>
      )}
      {canDecide && (
        <div className="ds-company__actions">
          {!details.savedAt && (
            <Button hierarchy="primary" size="sm" onClick={() => save(details)}>
              {confirmLabel ?? t('company.confirm')}
            </Button>
          )}
          <Button hierarchy={details.savedAt ? 'secondary' : 'link-gray'} size="sm" onClick={() => { setDraft(details); setEditing(true); }}>
            {t('company.change')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** One choice as a row of pills, like "What do you teach?" in the inspiration. */
function ChipRow({ label, options, value, onChange, hint }: { label: string; options: { key: string; label: string }[]; value: string; onChange: (key: string) => void; hint?: string }) {
  return (
    <div className="ds-company__field" role="radiogroup" aria-label={label}>
      <span className="ds-company__label">{label}</span>
      <div className="ds-company__chips">
        {options.map((o) => (
          <button key={o.key} type="button" role="radio" aria-checked={o.key === value} className={o.key === value ? 'ds-chip ds-chip--on' : 'ds-chip'} onClick={() => onChange(o.key)}>
            {o.key === value && <Icon name="check" size={14} />}
            {o.label}
          </button>
        ))}
      </div>
      {hint && <span className="ds-company__hint">{hint}</span>}
    </div>
  );
}

/** A short burst of confetti; nothing under reduced motion. Decorative. */
export function Confetti() {
  return (
    <div className="ds-confetti" aria-hidden="true">
      {Array.from({ length: 24 }, (_, i) => (
        <span key={i} className="ds-confetti__piece" />
      ))}
    </div>
  );
}
