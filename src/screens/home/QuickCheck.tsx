import { useState } from 'react';
import { useAppData, useRole, usePermissions, useT } from '../../app';
import { Badge, Button, InputField } from '../../components';
import { useProfile } from '../../profile';
import { answerQuickCheck, clearQuickCheckAnswer, useQuickCheck } from './answers';
import type { QuickCheckItem } from './answers';
import { roleNameOf } from './roles';

interface Row {
  label: string;
  value: string;
}

/**
 * The quick check at the end of step 2 (decision #38): the company's details, the people we found and
 * the language, each with a ready answer. A correction is a note for the tax advisor; nothing changes.
 */
export function QuickCheck({ company }: { company: string }) {
  const t = useT();
  const profile = useProfile();
  const { books } = useAppData();
  const customer = books.summary.customer;

  const started = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(customer.migration_started));
  const cards: { item: QuickCheckItem; title: string; rows: Row[] }[] = [
    {
      item: 'company',
      title: t('home.check.company.title'),
      rows: [
        { label: t('home.check.company.name'), value: company },
        { label: t('home.check.company.chart'), value: customer.chart_of_accounts },
        { label: t('home.check.company.currency'), value: customer.base_currency },
        { label: t('home.check.company.start'), value: started },
      ],
    },
    {
      item: 'people',
      title: t('home.check.people.title'),
      rows: customer.users.map((user) => ({ label: roleNameOf(profile, t, user.role), value: user.name })),
    },
    {
      item: 'language',
      title: t('home.check.language.title'),
      rows: [{ label: t('home.check.language.row'), value: t(`home.check.language.${profile.language}`) }],
    },
  ];

  return (
    <section className="ds-home__section" aria-labelledby="ds-home-check">
      <h2 id="ds-home-check" className="ds-home__heading">
        {t('home.check.title')}
      </h2>
      <p className="ds-home__note">{t('home.check.description')}</p>
      <ul className="ds-home__checks">
        {cards.map((card) => (
          <li key={card.item} className="ds-home__check">
            <CheckCard {...card} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function CheckCard({ item, title, rows }: { item: QuickCheckItem; title: string; rows: Row[] }) {
  const t = useT();
  const { role } = useRole();
  const { canDecide } = usePermissions();
  const answer = useQuickCheck()[item];
  const [correcting, setCorrecting] = useState(false);
  const [note, setNote] = useState('');
  const headingId = `ds-home-check-${item}`;

  const save = () => {
    answerQuickCheck(item, { status: 'corrected', note: note.trim(), by: role ?? '' });
    setCorrecting(false);
    setNote('');
  };

  return (
    <article className="ds-home__check-card" aria-labelledby={headingId}>
      <h3 id={headingId} className="ds-home__check-title">
        {title}
      </h3>
      <dl className="ds-home__rows">
        {rows.map((row, index) => (
          <div key={`${row.label}-${index}`} className="ds-home__row">
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
      {answer?.status === 'confirmed' && (
        <p className="ds-home__answer">
          <Badge size="sm" color="success">
            {t('home.check.confirmed')}
          </Badge>
        </p>
      )}
      {answer?.status === 'corrected' && (
        <p className="ds-home__answer">{t('home.check.noted', { note: answer.note })}</p>
      )}
      {!canDecide && !answer && <p className="ds-home__note">{t('home.check.readonly')}</p>}
      {canDecide && !correcting && (
        <div className="ds-home__check-actions">
          {!answer && (
            <Button hierarchy="secondary" size="sm" onClick={() => answerQuickCheck(item, { status: 'confirmed' })}>
              {t('home.check.confirm')}
            </Button>
          )}
          <Button hierarchy="link-gray" size="sm" onClick={() => (answer ? clearQuickCheckAnswer(item) : setCorrecting(true))}>
            {answer ? t('home.check.change') : t('home.check.wrong')}
          </Button>
        </div>
      )}
      {canDecide && correcting && (
        <div className="ds-home__correct">
          <InputField aria-label={t('home.check.note.label')} label={t('home.check.note.label')} hintText={t('home.check.note.hint')} value={note} onChange={(event) => setNote(event.target.value)} />
          <div className="ds-home__check-actions">
            <Button hierarchy="secondary" size="sm" disabled={note.trim() === ''} onClick={save}>
              {t('home.check.note.save')}
            </Button>
            <Button hierarchy="link-gray" size="sm" onClick={() => setCorrecting(false)}>
              {t('home.check.note.cancel')}
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
