import { useMemo, useState } from 'react';
import { Alert, Badge, Button, Icon, Modal, RadioGroup } from '../../components';
import type { RadioGroupItem } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useBreadcrumb } from '../../app/Breadcrumb';
import { useNavigator } from '../../app/Navigation';
import { decisionEffect } from '../../domain';
import type { DecisionGroup } from '../../domain';
import { useT } from '../../profile';
import { Effect } from './Effect';
import { AppliesTable, EvidenceBlocks } from './Evidence';
import { LABEL_COLOR, combineEffects, decidedClusters, nextOpenGroup, openQuestions, progressOf, suggestionSpread } from './model';
import type { Cluster } from './model';
import { useDecisionText } from './text';

/**
 * One group, open: the question and why it is here, the evidence, and then either the way to answer
 * (a role that can decide, before sign-off) or what was answered and what is still open (everyone else).
 */
export function GroupDetail({ group }: { group: DecisionGroup }) {
  const t = useT();
  const text = useDecisionText();
  const { books, groups } = useAppData();
  const { state, actions } = useApp();
  const { canDecide } = usePermissions();
  const { go } = useNavigator();
  const [apart, setApart] = useState<string | null>(null);

  const title = text.title(group);
  useBreadcrumb([{ key: 'group', label: title }]);

  const decisions = state.decisions;
  const signedOff = state.signedOff !== null;
  const editable = canDecide && !signedOff;
  const { open } = progressOf(group, decisions);
  const openOrdered = openQuestions(group, decisions).map((question) => question.decisionId);
  const apartId = apart !== null && open.includes(apart) ? apart : null;

  // Batch: one answer for every open question. Single: one question at a time (a group that can't be
  // answered at once, the last one left of a batch, or one taken out of the batch). None: nothing to answer.
  const mode: 'batch' | 'single' | 'none' = !editable || open.length === 0 ? 'none' : apartId !== null ? 'single' : group.canApplyToAll && open.length > 1 ? 'batch' : 'single';
  const scope = mode === 'batch' ? openOrdered : mode === 'single' ? [apartId ?? openOrdered[0]] : [];
  const clusters = decidedClusters(group, decisions);
  const { lines, waiting, blockers } = text.reasons(group, decisions);
  const shownDecision = books.decisionById.get(scope[0] ?? openOrdered[0] ?? group.decisionIds[0])!;
  const nextGroup = nextOpenGroup(groups, decisions, group.id);

  const answered = (ids: string[]) => {
    setApart(null);
    if (open.some((id) => !ids.includes(id))) return; // more of this group is still open: stay
    const next = nextOpenGroup(groups, { ...decisions, ...Object.fromEntries(ids.map((id) => [id, { option: '', by: '', at: '' }])) }, group.id);
    go('decisions', next ? { groupId: next.id } : {});
  };
  const undo = (ids: string[]) => actions.undo(ids);
  const takeBack = (id: string) => {
    actions.undo([id]);
    setApart(id);
  };

  return (
    <div className="ds-decisions__detail">
      <header className="ds-decisions__header">
        <div className="ds-decisions__crumbs">
          <Button hierarchy="link-gray" size="sm" iconLeading={<Icon name="arrow-left" size={16} />} onClick={() => go('decisions')}>
            {t('decisions.detail.back')}
          </Button>
          <span className="ds-decisions__muted">{t('decisions.detail.position', { rank: group.rank, total: groups.length })}</span>
        </div>
        <h1 className="ds-decisions__title">{title}</h1>
        <div className="ds-decisions__badges">
          <Badge size="sm" color={LABEL_COLOR[group.label]}>
            {t(`urgency.label.${group.label}`)}
          </Badge>
          {group.canApplyToAll && group.count > 1 && (
            <Badge size="sm" color="gray" type="badge-color">
              {t('decisions.quick')}
            </Badge>
          )}
        </div>
        <p className="ds-decisions__lead">{text.why(group)}</p>
        {(lines.length > 0 || waiting) && (
          <ul className="ds-decisions__lines ds-decisions__reasons" aria-label={t('decisions.reasons.label')}>
            {waiting && <li>{waiting}</li>}
            {lines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        {blockers.length > 0 && editable && (
          <div className="ds-decisions__blockers">
            {blockers.map((blocker) => (
              <Button key={blocker.id} hierarchy="link-color" size="sm" onClick={() => go('decisions', { groupId: blocker.id })}>
                {t('decisions.waiting.open', { title: text.title(blocker) })}
              </Button>
            ))}
          </div>
        )}
      </header>

      {signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}

      {clusters.length > 0 && <Answered group={group} clusters={clusters} editable={editable} onUndo={undo} />}

      {open.length > 0 && !canDecide && (
        <p className="ds-decisions__notice">
          {t('decisions.record.open', { role: text.decidingRole })} {t('decisions.record.openCount', { open: open.length, count: group.count })}
        </p>
      )}

      {open.length > 0 && (
        <p className="ds-decisions__question">
          {shownDecision.question}
          {mode === 'single' && apartId === null && group.count > 1 && (
            <span className="ds-decisions__muted"> {t('decisions.question.position', { n: group.count - open.length + 1, total: group.count })}</span>
          )}
        </p>
      )}

      {group.count > 1 && <AppliesTable group={group} editable={editable} onApart={setApart} onChange={takeBack} />}
      {(group.count === 1 || mode === 'single') && (
        <section className="ds-decisions__section" aria-label={t('decisions.evidence.title')}>
          <h2 className="ds-decisions__heading">{t('decisions.evidence.title')}</h2>
          <EvidenceBlocks decisionId={mode === 'single' ? scope[0] : group.decisionIds[0]} />
        </section>
      )}

      {mode !== 'none' && (
        <AnswerForm
          key={`${mode}:${scope.length}:${scope[0]}`}
          group={group}
          scope={scope}
          batch={mode === 'batch'}
          leave={apartId !== null && group.canApplyToAll ? () => setApart(null) : undefined}
          onAnswered={answered}
        />
      )}

      {editable && open.length === 0 && nextGroup && (
        <div className="ds-decisions__actions">
          <Button hierarchy="cta" onClick={() => go('decisions', { groupId: nextGroup.id })}>
            {t('decisions.next')}
          </Button>
        </div>
      )}
    </div>
  );
}

/** What was answered for a group, by whom and when, with the effect it has, and the way to take it back until sign-off. */
function Answered({ group, clusters, editable, onUndo }: { group: DecisionGroup; clusters: Cluster[]; editable: boolean; onUndo: (ids: string[]) => void }) {
  const t = useT();
  const text = useDecisionText();
  const { books } = useAppData();
  return (
    <div className="ds-decisions__answers">
      {clusters.map((cluster) => {
        const effect = combineEffects(cluster.ids.map((id) => decisionEffect(books, id, cluster.option)));
        return (
          <section key={`${cluster.option}:${cluster.by}:${cluster.at}`} className="ds-decisions__answered" aria-label={t('decisions.answered.label', { group: text.title(group) })}>
            <div className="ds-decisions__answered-head">
              <h2 className="ds-decisions__heading">{t('decisions.answered.title', { count: cluster.ids.length })}</h2>
              {editable && (
                <Button hierarchy="secondary" size="sm" iconLeading={<Icon name="flip-backward" size={16} />} onClick={() => onUndo(cluster.ids)}>
                  {t('decisions.undo')}
                </Button>
              )}
            </div>
            <p className="ds-decisions__text">
              {t('decisions.answered.line', { option: text.optionLabel(cluster.ids[0], cluster.option), role: text.roleName(cluster.by), when: text.when(cluster.at) })}
            </p>
            <Effect effect={effect} headingLevel={3} titleKey="decisions.effect.titleDone" />
          </section>
        );
      })}
    </div>
  );
}

/** The options of the open question or questions, the effect of the one chosen, and the confirm. */
function AnswerForm({ group, scope, batch, leave, onAnswered }: { group: DecisionGroup; scope: string[]; batch: boolean; leave?: () => void; onAnswered: (ids: string[]) => void }) {
  const t = useT();
  const text = useDecisionText();
  const { books } = useAppData();
  const { actions } = useApp();
  const representative = books.decisionById.get(scope[0])!;

  const spread = useMemo(() => suggestionSpread(books, scope), [books, scope]);
  const sole = spread.length === 1 && spread[0].count === scope.length ? spread[0].option : null;
  const suggested = batch ? sole : representative.suggested_option;
  const [choice, setChoice] = useState<string | null>(suggested && representative.options.some((o) => o.id === suggested) ? suggested : null);
  const [confirming, setConfirming] = useState(false);

  const effect = useMemo(() => (choice === null ? null : combineEffects(scope.map((id) => decisionEffect(books, id, choice)))), [books, scope, choice]);

  const suggestedBadge = (optionId: string) => {
    if (batch && spread.length > 1) {
      const count = spread.find((s) => s.option === optionId)?.count ?? 0;
      return count > 0 ? (
        <Badge size="sm" color="blue-light">
          {t('decisions.suggested.count', { count })}
        </Badge>
      ) : undefined;
    }
    return optionId === suggested ? (
      <Badge size="sm" color="blue-light">
        {t('decisions.suggested')}
      </Badge>
    ) : undefined;
  };

  const items: RadioGroupItem[] = representative.options.map((option) => ({
    value: option.id,
    label: option.label,
    icon: <Icon name={option.id === suggested ? 'check-circle' : 'edit-03'} size={20} />,
    badge: suggestedBadge(option.id),
  }));

  const confirm = () => {
    if (choice === null) return;
    actions.decide(scope, choice, group.id);
    setConfirming(false);
    onAnswered(scope);
  };

  const chosenLabel = choice === null ? '' : text.optionLabel(scope[0], choice);
  const hint = batch && spread.length > 1 ? t('decisions.spread.lead', { count: scope.length, accounts: spread.length }) : suggested ? null : t('decisions.suggestion.none');

  return (
    <>
      <section className="ds-decisions__section" aria-label={t('decisions.answer.title')}>
        <h2 className="ds-decisions__heading">{t('decisions.answer.title')}</h2>
        {hint && <p className="ds-decisions__text">{hint}</p>}
        {suggested && representative.why_suggested && (
          <p className="ds-decisions__text">{t('decisions.suggestion.why', { why: representative.why_suggested })}</p>
        )}
        <RadioGroup name={`answer-${group.id}-${scope[0]}`} type="icon-card" size="md" items={items} value={choice ?? undefined} onChange={setChoice} />
      </section>

      {effect && <Effect effect={effect} />}

      <div className="ds-decisions__actions">
        <Button hierarchy="cta" disabled={choice === null} onClick={() => (batch ? setConfirming(true) : confirm())}>
          {batch ? t('decisions.confirm.batch', { count: scope.length }) : t('decisions.confirm')}
        </Button>
        {leave && (
          <Button hierarchy="secondary" onClick={leave}>
            {t('decisions.group.back')}
          </Button>
        )}
      </div>

      <Modal
        open={confirming}
        onCancel={() => setConfirming(false)}
        onConfirm={confirm}
        title={t('decisions.modal.title', { count: scope.length })}
        description={t('decisions.modal.description', { count: scope.length, option: chosenLabel })}
        confirmLabel={t('decisions.modal.confirm', { count: scope.length })}
        cancelLabel={t('decisions.modal.cancel')}
      />
    </>
  );
}
