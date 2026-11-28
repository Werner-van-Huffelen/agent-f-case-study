import { useState } from 'react';
import { useApp, useAppData, useRole, usePermissions, useT } from '../../app';
import { Badge, Button, InputField } from '../../components';
import { useProfile } from '../../profile';
import { useQuickCheck } from './answers';
import type { QuickCheckItem } from './answers';
import { roleNameOf } from './roles';

const ITEMS: QuickCheckItem[] = ['company', 'people', 'language'];

/**
 * The quick check at the end of step 2 (decision #38): one compact card with the company's details.
 * "Looks right" confirms them (and the people and language behind them); "Change" opens the rest, where
 * a correction is a note for the tax advisor. Nothing in the books changes.
 */
export function QuickCheck({ company, primary = false }: { company: string; /** The step to do now (decision 145): its confirm is the page's one coral button. */ primary?: boolean }) {
  const t = useT();
  const profile = useProfile();
  const { role } = useRole();
  const { actions } = useApp();
  const { canDecide } = usePermissions();
  const { books } = useAppData();
  const customer = books.summary.customer;
  const answer = useQuickCheck().company;
  const [changing, setChanging] = useState(false);
  const [note, setNote] = useState('');

  const started = new Intl.DateTimeFormat(profile.locale, { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(customer.migration_started));
  const line = t('home.check.company.line', { company, chart: customer.chart_of_accounts, currency: customer.base_currency, date: started });

  const save = () => {
    actions.answerQuickCheck(['company'], { status: 'corrected', note: note.trim(), by: role ?? '' });
    setChanging(false);
    setNote('');
  };
  const confirm = () => actions.answerQuickCheck(ITEMS, { status: 'confirmed' });
  // "Change" opens the form, prefilled with the note when there is one; the answer stays until a new one is saved.
  const change = () => {
    setNote(answer?.status === 'corrected' ? answer.note : '');
    setChanging(true);
  };

  return (
    <section className="ds-home__section ds-home__check" aria-labelledby="ds-home-check">
      <h2 id="ds-home-check" className="ds-home__heading">
        {t('home.check.company.title')}
      </h2>
      <p className="ds-home__line">{line}</p>

      {answer?.status === 'confirmed' && (
        <p>
          <Badge size="sm" color="success">
            {t('home.check.confirmed')}
          </Badge>
        </p>
      )}
      {answer?.status === 'corrected' && <p className="ds-home__line">{t('home.check.noted', { note: answer.note })}</p>}
      {!canDecide && !answer && <p className="ds-home__note">{t('home.check.readonly')}</p>}

      {canDecide && !changing && (
        <div className="ds-home__check-actions">
          {!answer && (
            <Button hierarchy={primary ? 'cta' : 'secondary'} size="sm" onClick={confirm}>
              {t('home.check.confirm')}
            </Button>
          )}
          <Button hierarchy="link-gray" size="sm" onClick={change}>
            {t('home.check.change')}
          </Button>
        </div>
      )}

      {canDecide && changing && (
        <div className="ds-home__correct">
          <dl className="ds-home__rows">
            {customer.users.map((user, index) => (
              <div key={`${user.role}-${index}`} className="ds-home__row">
                <dt>{roleNameOf(profile, t, user.role)}</dt>
                <dd>{user.name}</dd>
              </div>
            ))}
            <div className="ds-home__row">
              <dt>{t('home.check.language.title')}</dt>
              <dd>{t(`home.check.language.${profile.language}`)}</dd>
            </div>
          </dl>
          <InputField aria-label={t('home.check.note.label')} label={t('home.check.note.label')} hintText={t('home.check.note.hint')} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="ds-home__check-actions">
            <Button hierarchy="secondary" size="sm" disabled={note.trim() === ''} onClick={save}>
              {t('home.check.note.save')}
            </Button>
            <Button hierarchy="link-gray" size="sm" onClick={() => setChanging(false)}>
              {t('home.check.note.cancel')}
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
