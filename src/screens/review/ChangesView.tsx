import { useState } from 'react';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { Badge, Button, Icon } from '../../components';
import { useT } from '../../profile';
import { AnsweredRow, Subject } from '../decisions/Answered';
import { decidedClusters } from '../decisions/model';
import { useDecisionText } from '../decisions/text';
import './changes.css';

/**
 * Your changes (decision 176): everything the review changed, in one place, so it is easy to check and to
 * take back. The counts on top; then each question with its answers (Change opens it again in the
 * conversation, Undo takes the answer back); the rules made from answers; and the records added from files.
 * Nothing here is new data: it reads the answers and rules the review already saved.
 */
export function ChangesView({ onChange, onBack }: { onChange: (groupId: string) => void; onBack: () => void }) {
  const t = useT();
  const text = useDecisionText();
  const { groups } = useAppData();
  const { state, actions } = useApp();
  const { canDecide } = usePermissions();
  const editable = canDecide && state.signedOff === null;

  // The cards on top filter the list below (decision 192): one at a time, a second click shows everything again.
  const [filter, setFilter] = useState<Filter | null>(null);
  const keep = (option: string) => (filter === 'matched' ? MATCHED.has(option) : filter === 'open' ? option === 'leave_open' : true);
  // Questions put to the customer count as left open (decision 193): listed with the answers, with the way back.
  const waitingOf = (ids: string[]) => ids.filter((id) => id in state.waiting && !(id in state.decisions));
  const answered = groups
    .map((group) => ({
      group,
      clusters: decidedClusters(group, state.decisions).filter((c) => keep(c.option)),
      waiting: filter === null || filter === 'answers' || filter === 'open' ? waitingOf(group.decisionIds) : [],
    }))
    .filter((entry) => entry.clusters.length > 0 || entry.waiting.length > 0);
  const shows = (section: 'answers' | 'rules' | 'added') => filter === null || (section === 'answers' ? ANSWER_FILTERS.has(filter) : filter === section);
  const count = (pred: (option: string) => boolean) => Object.values(state.decisions).filter((d) => pred(d.option)).length;
  const total = Object.keys(state.decisions).length;
  const matched = count((o) => MATCHED.has(o));
  const leftOpen = count((o) => o === 'leave_open') + waitingOf(Object.keys(state.waiting)).length;
  const added = state.added ?? [];

  if (total === 0 && state.rules.length === 0 && added.length === 0) {
    return (
      <section className="ds-changes" aria-label={t('changes.title')}>
        <ChangesEmpty onBack={onBack} />
      </section>
    );
  }

  return (
    <section className="ds-changes" aria-label={t('changes.title')}>
      <ul className="ds-changes__stats" aria-label={t('changes.stats')}>
        {(
          [
            ['answers', total],
            ['matched', matched],
            ['rules', state.rules.length],
            ['open', leftOpen],
            ['added', added.length],
          ] as const
        ).map(([key, value]) => (
          <li key={key}>
            <button
              type="button"
              className="ds-changes__stat"
              aria-pressed={filter === key}
              disabled={value === 0}
              onClick={() => setFilter((now) => (now === key ? null : key))}
            >
              <span className="ds-changes__stat-value">{value}</span>
              {t(`changes.stat.${key}`)}
            </button>
          </li>
        ))}
      </ul>

      {shows('answers') && answered.length > 0 && (
        <section className="ds-changes__section" aria-labelledby="ds-changes-answers">
          <h3 id="ds-changes-answers" className="ds-changes__title">{t('changes.answers')}</h3>
          <ul className="ds-changes__groups">
            {answered.map(({ group, clusters, waiting }) => (
              <li key={group.id} className="ds-changes__group">
                <div className="ds-changes__group-head">
                  <span className="ds-changes__group-title">{text.title(group)}</span>
                  {clusters.length > 0 && <Badge size="sm" color="gray">{t('changes.answered', { count: clusters.reduce((n, c) => n + c.ids.length, 0), total: group.count })}</Badge>}
                  {editable && clusters.length > 0 && (
                    <Button
                      hierarchy="link-gray"
                      size="sm"
                      iconLeading={<Icon name="edit-02" size={14} />}
                      onClick={() => {
                        // Change: take the answers back and ask the question again in the conversation.
                        actions.undo(clusters.flatMap((c) => c.ids));
                        onChange(group.id);
                      }}
                    >
                      {t('changes.change')}
                    </Button>
                  )}
                </div>
                {clusters.map((cluster) => (
                  <AnsweredRow key={`${cluster.option}-${cluster.at}-${cluster.ids[0]}`} cluster={cluster} editable={editable} onUndo={(ids) => actions.undo(ids)} />
                ))}
                {waiting.map((id) => (
                  <div key={id} className="ds-changes__waiting">
                    <Subject decisionId={id} />
                    <Badge size="sm" color="blue">{t('changes.waiting')}</Badge>
                    {editable && (
                      <Button hierarchy="link-color" size="sm" onClick={() => onChange(group.id)}>
                        {t('changes.waiting.open')}
                      </Button>
                    )}
                  </div>
                ))}
              </li>
            ))}
          </ul>
        </section>
      )}

      {shows('rules') && state.rules.length > 0 && (
        <section className="ds-changes__section" aria-labelledby="ds-changes-rules">
          <h3 id="ds-changes-rules" className="ds-changes__title">{t('changes.rules')}</h3>
          <ul className="ds-changes__rows">
            {state.rules.map((rule) => (
              <li key={rule.description} className="ds-changes__row">
                <span className="ds-changes__icon" aria-hidden="true"><Icon name="stars-01" size={16} /></span>
                <span className="ds-changes__row-text">
                  <span className="ds-changes__strong">{t('review.learn.rule', { description: rule.description, account: rule.label })}</span>
                  <span className="ds-changes__muted">{t('changes.rule.note')}</span>
                </span>
                {editable && <Button hierarchy="link-gray" size="sm" onClick={() => actions.removeRule(rule.description)}>{t('changes.rule.remove')}</Button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {shows('added') && added.length > 0 && (
        <section className="ds-changes__section" aria-labelledby="ds-changes-added">
          <h3 id="ds-changes-added" className="ds-changes__title">{t('changes.added')}</h3>
          <ul className="ds-changes__rows">
            {added.map((record) => (
              <li key={record.id} className="ds-changes__row">
                <span className="ds-changes__icon" aria-hidden="true"><Icon name={record.kind === 'invoice' ? 'file-02' : record.kind === 'supplier' ? 'truck-01' : 'users-01'} size={16} /></span>
                <span className="ds-changes__row-text">
                  <span className="ds-changes__strong">
                    {record.name}
                    {record.demo && <Badge size="sm" color="warning">{t('upload.demo')}</Badge>}
                  </span>
                  <span className="ds-changes__muted">{t(`changes.added.${record.kind}`, { file: record.file })}</span>
                </span>
                {editable && <Button hierarchy="link-gray" size="sm" onClick={() => actions.removeAdded(record.id)}>{t('changes.added.remove')}</Button>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}

type Filter = 'answers' | 'matched' | 'rules' | 'open' | 'added';
const MATCHED: ReadonlySet<string> = new Set(['assign_invoice', 'pick_credit_note']);
const ANSWER_FILTERS: ReadonlySet<Filter> = new Set(['answers', 'matched', 'open']);

/** The three kinds of change the tab will hold, drawn as a preview: an answer, a rule, a record from a file. */
const PREVIEW = [
  { key: 'answer', icon: 'check', tone: 'success' },
  { key: 'rule', icon: 'stars-01', tone: 'coral' },
  { key: 'file', icon: 'file-02', tone: 'neutral' },
] as const;

/**
 * Nothing changed yet (decision 180): a preview of what will land here instead of an empty page. Three
 * stacked rows show the kinds of change, each with its way back, so the tab explains itself without a
 * paragraph; one line says it, and the button goes back to the conversation.
 */
function ChangesEmpty({ onBack }: { onBack: () => void }) {
  const t = useT();
  return (
    <div className="ds-changes-empty">
      <ul className="ds-changes-empty__preview" aria-hidden="true">
        {PREVIEW.map((row) => (
          <li key={row.key} className={`ds-changes-empty__row ds-changes-empty__row--${row.key}`}>
            <span className={`ds-changes-empty__icon ds-changes-empty__icon--${row.tone}`}><Icon name={row.icon} size={16} /></span>
            <span className="ds-changes-empty__lines">
              <span className="ds-changes-empty__label">{t(`changes.empty.${row.key}`)}</span>
              <span className="ds-changes-empty__bar" />
            </span>
            <span className="ds-changes-empty__undo">{t(row.key === 'answer' ? 'changes.empty.undo' : 'changes.empty.remove')}</span>
          </li>
        ))}
      </ul>
      <h3 className="ds-changes-empty__title">{t('changes.empty.title')}</h3>
      <p className="ds-changes-empty__text">{t('changes.empty.description')}</p>
      <Button hierarchy="cta" iconTrailing={<Icon name="arrow-right" size={16} />} onClick={onBack}>{t('changes.empty.back')}</Button>
    </div>
  );
}
