import { useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Alert, Badge, Button, Disclosure, Icon, Modal, RadioGroup } from '../../components';
import type { RadioGroupItem } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { decisionEffect, optionInput, partnerOf, recordKindFor, vatIdFlagReason } from '../../domain';
import type { DecisionGroup } from '../../domain';
import { useT } from '../../profile';
import { AnsweredList, RecordPicker, Subject } from './Answered';
import { AnswerOverlay, useCountryName } from './AnswerOverlay';
import { Effect, EffectLine } from './Effect';
import { AppliesTable, EvidenceBlocks } from './Evidence';
import { LABEL_COLOR, combineEffects, decidedClusters, nextOpenGroup, openQuestions, progressOf, suggestionSpread } from './model';
import { useDecisionText } from './text';
import { clearCompose, useComposeRequest } from '../guide/compose';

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
  // The engine's "zero-rated EU invoices need a valid one" only fits zero-rated sales: a domestic partner has its own line.
  const showEngineQuestion = group.decisionType !== 'malformed_vat_id' || group.kind === 'zeroRatedNoVatId';
  const nextGroup = nextOpenGroup(groups, decisions, group.id);
  const waitingIds = open.filter((id) => id in state.waiting);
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

  // Questions that differ from one to the next are asked one by one, with the question in view; otherwise it sits with the reasons.
  const questionShown = open.length > 0 && mode === 'single' && group.count > 1;

  // What the answer rests on, on demand: the records of one question, or the table of the whole group.
  const evidence: ReactNode = (
    <>
      {group.count > 1 && <AppliesTable group={group} editable={editable} onApart={setApart} onChange={takeBack} now={mode === 'single' ? scope[0] : undefined} />}
      {(group.count === 1 || mode === 'single') && (
        <Disclosure label={t('decisions.evidence.title')}>
          <EvidenceBlocks decisionId={mode === 'single' ? scope[0] : group.decisionIds[0]} />
        </Disclosure>
      )}
    </>
  );

  return (
    <>
    <ScreenHeader
      title={title}
      subtitle={t('decisions.detail.position', { rank: group.rank, total: groups.length })}
      back={{ label: t('decisions.detail.back'), onClick: () => go('decisions') }}
      meta={
        <>
          <Badge size="sm" color={LABEL_COLOR[group.label]}>
            {t(`urgency.label.${group.label}`)}
          </Badge>
          {group.canApplyToAll && group.count > 1 && (
            <Badge size="sm" color="gray" type="badge-color">
              {t('decisions.quick')}
            </Badge>
          )}
        </>
      }
    />
    <div className="ds-decisions ds-decisions__detail">
      <header className="ds-decisions__header">
        <p className="ds-decisions__lead">{text.why(group)}</p>
        {blockers.length > 0 && editable && (
          <div className="ds-decisions__blockers">
            {blockers.map((blocker) => (
              <Button key={blocker.id} hierarchy="link-color" size="sm" onClick={() => go('decisions', { groupId: blocker.id })}>
                {t('decisions.waiting.open', { title: text.title(blocker) })}
              </Button>
            ))}
          </div>
        )}
        {group.decisionType === 'malformed_vat_id' && <VatFlag group={group} />}
        <Disclosure label={t('decisions.reasons.show')}>
          <div className="ds-decisions__why">
            {(lines.length > 0 || waiting) && (
              <ul className="ds-decisions__lines" aria-label={t('decisions.reasons.label')}>
                {waiting && <li>{waiting}</li>}
                {lines.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
            )}
            {open.length > 0 && !questionShown && showEngineQuestion && <p className="ds-decisions__text">{shownDecision.question}</p>}
          </div>
        </Disclosure>
      </header>

      {signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}

      {waitingIds.length > 0 && <WaitingCard ids={waitingIds} editable={editable} />}

      {clusters.length > 0 && <AnsweredList group={group} clusters={clusters} editable={editable} onUndo={undo} />}

      {open.length > 0 && !canDecide && (
        <p className="ds-decisions__notice">{t('decisions.record.openCount', { open: open.length, count: group.count, role: text.decidingRole })}</p>
      )}

      {questionShown && (
        <p className="ds-decisions__question">
          {shownDecision.question}
          {apartId === null && <span className="ds-decisions__muted"> {t('decisions.question.position', { n: group.count - open.length + 1, total: group.count })}</span>}
        </p>
      )}
      {questionShown && (
        <p className="ds-decisions__now" aria-label={t('decisions.subject.label')}>
          <Subject decisionId={scope[0]} withLineage />
        </p>
      )}

      {evidence}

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
    </>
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
  const [composing, setComposing] = useState(false);
  const request = useComposeRequest();
  // The guide can ask this page to open the composer for an answer that needs a value.
  useEffect(() => {
    if (request && request.groupId === group.id && representative.options.some((o) => o.id === request.option)) {
      setChoice(request.option);
      setComposing(true);
      clearCompose();
    }
  }, [request, group.id, representative]);
  // An option that points at a record (the invoice a payment settles) can't be confirmed before one is picked.
  const [recordId, setRecordId] = useState<string | null>(null);
  const pickKind = choice !== null && scope.length === 1 ? recordKindFor(representative.type, choice) : null;

  const effect = useMemo(
    () => (choice === null ? null : combineEffects(scope.map((id) => decisionEffect(books, id, choice, pickKind !== null && recordId !== null ? { recordId } : {})))),
    [books, scope, choice, pickKind, recordId],
  );
  const needsRecord = pickKind !== null && recordId === null;
  // An option that needs a value or a message is answered in the composer, never with a bare click.
  const needsInput = choice !== null && optionInput(representative.type, choice) !== null;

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
    if (needsRecord) return;
    actions.decide(scope, choice, group.id, pickKind !== null ? (recordId ?? undefined) : undefined);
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
        <RadioGroup name={`answer-${group.id}-${scope[0]}`} type="icon-card" size="md" items={items} value={choice ?? undefined} onChange={(next) => {
            setChoice(next);
            setRecordId(null);
            if (optionInput(representative.type, next) !== null) setComposing(true);
          }} />
        {suggested && representative.why_suggested && (
          <Disclosure label={t('decisions.suggestion.show')}>
            <p className="ds-decisions__text">{t('decisions.suggestion.why', { why: representative.why_suggested })}</p>
          </Disclosure>
        )}
      </section>

      {pickKind !== null && choice !== null && (
        <section className="ds-decisions__section" aria-label={t(`decisions.pick.title.${pickKind}`)}>
          <h2 className="ds-decisions__heading">{t(`decisions.pick.title.${pickKind}`)}</h2>
          <RecordPicker decisionId={scope[0]} option={choice} value={recordId} onPick={setRecordId} />
        </section>
      )}

      {effect && !needsRecord && (
        <Disclosure label={t('decisions.effect.title')}>
          <Effect effect={effect} hideTitle />
        </Disclosure>
      )}


      {effect && !needsRecord && !needsInput && <EffectLine effect={effect} />}

      <div className="ds-decisions__actions">
        <Button hierarchy="cta" disabled={choice === null || needsRecord} onClick={() => (needsInput ? setComposing(true) : batch ? setConfirming(true) : confirm())}>
          {needsInput ? t('decisions.input.continue') : batch ? t('decisions.confirm.batch', { count: scope.length }) : t('decisions.confirm')}
        </Button>
        {leave && (
          <Button hierarchy="secondary" onClick={leave}>
            {t('decisions.group.back')}
          </Button>
        )}
      </div>

      {composing && choice !== null && needsInput && (
        <AnswerOverlay
          group={group}
          scope={scope}
          option={choice}
          onClose={() => setComposing(false)}
          onDone={(ids) => {
            setComposing(false);
            // Asking the customer leaves the question open; an entered value answers it.
            if (optionInput(representative.type, choice)?.kind !== 'email') onAnswered(ids);
          }}
        />
      )}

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

/** Why the VAT id is flagged, from the data and the country's format, with its source row behind "Show details". */
function VatFlag({ group }: { group: DecisionGroup }) {
  const t = useT();
  const { books } = useAppData();
  const countryName = useCountryName();
  const decision = books.decisionById.get(group.decisionIds[0]);
  const partnerId = decision ? partnerOf(books, decision) : undefined;
  const partner = partnerId ? books.partnerById.get(partnerId) : undefined;
  if (!partner) return null;
  const problem = vatIdFlagReason(partner.vat_id, partner.country);
  return (
    <div className="ds-decisions__why">
      {problem && <p className="ds-decisions__text">{t(problem.key, { ...problem.params, countryName: countryName(partner.country) })}</p>}
      {group.kind === 'malformedVatIdDomestic' && <p className="ds-decisions__text">{t('decisions.vat.domestic')}</p>}
      <Disclosure label={t('decisions.vat.details')}>
        <p className="ds-decisions__text">{t('decisions.vat.source', { file: partner.source.file, row: partner.source.row, load: partner.source.load })}</p>
      </Disclosure>
    </div>
  );
}

/** The customer was asked by e-mail (simulated): the question is open and waits for a reply. */
function WaitingCard({ ids, editable }: { ids: string[]; editable: boolean }) {
  const t = useT();
  const text = useDecisionText();
  const { state, actions } = useApp();
  const record = state.waiting[ids[0]];
  return (
    <section className="ds-decisions__notice" aria-label={t('decisions.waiting.title')}>
      <h2 className="ds-decisions__heading">{t('decisions.waiting.title')}</h2>
      <p className="ds-decisions__text">{t('decisions.waiting.sent', { to: record.to, when: text.when(record.at) })}</p>
      <Disclosure label={t('decisions.waiting.show')}>
        <p className="ds-decisions__text ds-decisions__mail">
          <strong>{record.subject}</strong>
          {'\n'}
          {record.body}
        </p>
      </Disclosure>
      {editable && (
        <Button hierarchy="link-color" size="sm" onClick={() => actions.withdrawAsk(ids)}>
          {t('decisions.waiting.withdraw')}
        </Button>
      )}
    </section>
  );
}
