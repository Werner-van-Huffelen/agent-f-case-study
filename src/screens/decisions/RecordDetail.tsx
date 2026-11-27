import type { ReactNode } from 'react';
import { Alert, Badge, Disclosure } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { partnerOf, vatIdFlagReason } from '../../domain';
import type { DecisionGroup } from '../../domain';
import { useT } from '../../profile';
import { AnsweredList } from './Answered';
import { useCountryName } from './country';
import { AppliesTable, EvidenceBlocks } from './Evidence';
import { LABEL_COLOR, decidedClusters, progressOf } from './model';
import { useDecisionText } from './text';

/**
 * One group of the decision record: the question and why it is here, the evidence, what was answered and
 * by whom, and what is still open with the person who decides. Read-only: answering is for the review thread.
 */
export function RecordDetail({ group }: { group: DecisionGroup }) {
  const t = useT();
  const text = useDecisionText();
  const { groups } = useAppData();
  const { state } = useApp();
  const { go } = useNavigator();

  const title = text.question(group);
  const decisions = state.decisions;
  const { open } = progressOf(group, decisions);
  const clusters = decidedClusters(group, decisions);
  const { lines, waiting } = text.reasons(group, decisions);
  const waitingIds = open.filter((id) => id in state.waiting);

  // What the answer rests on: the records of the question, or the table of the whole group.
  const evidence: ReactNode = (
    <>
      {group.count > 1 && <AppliesTable group={group} />}
      {group.count === 1 && (
        <Disclosure label={t('decisions.evidence.title')}>
          <EvidenceBlocks decisionId={group.decisionIds[0]} />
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
            </div>
          </Disclosure>
        </header>

        {state.signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}

        {waitingIds.length > 0 && <WaitingCard ids={waitingIds} />}

        {clusters.length > 0 && <AnsweredList group={group} clusters={clusters} editable={false} onUndo={() => undefined} />}

        {open.length > 0 && <p className="ds-decisions__notice">{t('decisions.record.openCount', { open: open.length, count: group.count, role: text.decidingRole })}</p>}

        {evidence}
      </div>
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
function WaitingCard({ ids }: { ids: string[] }) {
  const t = useT();
  const text = useDecisionText();
  const { state } = useApp();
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
    </section>
  );
}
