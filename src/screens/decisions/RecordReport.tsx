import { useMemo, useState } from 'react';
import { Alert, Badge, Button, ProgressBar } from '../../components';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { hasString } from '../../app/titles';
import { useOpenQuestions } from '../books/shared/parts';
import { useProfile, useT } from '../../profile';
import { Subject } from './Answered';
import { Figure } from './Figure';
import { riskNoteKey } from './focus';
import { RecordList } from './RecordList';
import { buildReport, riskTarget } from './report';
import type { OpenRow, VatRow } from './report';
import { useDecisionText } from './text';

/** How many of the questions were decided, from what the books hold. */
function useProgress() {
  const { groups } = useAppData();
  const { state } = useApp();
  return useMemo(() => {
    const ids = groups.flatMap((group) => group.decisionIds);
    return { decided: ids.filter((id) => id in state.decisions).length, total: ids.length };
  }, [groups, state.decisions]);
}

/**
 * Before sign-off the tax advisor gets the progress and nothing else from the list (decision 124): the books are
 * still being reviewed by the person who decides.
 */
export function RecordPending() {
  const t = useT();
  const text = useDecisionText();
  const { decided, total } = useProgress();
  return (
    <>
      <ScreenHeader title={t('shell.nav.record')} titleId="ds-decisions-title" />
      <section className="ds-decisions" aria-labelledby="ds-decisions-title">
        <Alert variant="info" title={t('record.pending.title', { role: text.decidingRole })}>
          {t('record.pending.body')}
        </Alert>
        <ProgressBar value={decided} max={total} label={t('record.pending.progress', { decided, total })} />
      </section>
    </>
  );
}

/**
 * The tax advisor's record after sign-off, as an audit report (decision 125): who signed off and what is left
 * open first, then the decisions that change VAT, then the others as counts per category. Read-only.
 */
export function RecordReport() {
  const t = useT();
  const text = useDecisionText();
  const profile = useProfile();
  const { books, groups, findings, company } = useAppData();
  const { state } = useApp();
  const { go } = useNavigator();
  const questions = useOpenQuestions();
  const [all, setAll] = useState(false);

  const report = useMemo(() => buildReport(books, groups, state.decisions, questions.taxInvoiceIds), [books, groups, state.decisions, questions.taxInvoiceIds]);
  if (all) return <RecordList decidedOnly onBack={() => setAll(false)} />;

  const show = (groupId: string) => go('decisions', { groupId });
  const signedOff = state.signedOff;
  const counted = (key: string, count: number) => t(count === 1 && hasString(profile, `${key}.one`) ? `${key}.one` : key, { count });
  const dateFormat = new Intl.DateTimeFormat(profile.locale, { dateStyle: 'long' });
  const balanced = books.summary.balance_check.balanced;

  return (
    <>
      <ScreenHeader title={t('record.title', { company })} titleId="ds-record-title" subtitle={t('record.lead')} />
      <div className="ds-decisions ds-record" role="region" aria-labelledby="ds-record-title">
        <ul className="ds-record__facts" aria-label={t('record.title', { company })}>
          {signedOff && <li>{t('record.summary.signed', { role: text.roleName(signedOff.by).toLocaleLowerCase(profile.locale), date: dateFormat.format(new Date(signedOff.at)) })}</li>}
          <li>{t('record.summary.decided', { decided: report.decided, total: report.total })}</li>
          <li>{t(balanced ? 'record.summary.balanced' : 'record.summary.unbalanced')}</li>
          <li>{findings.length === 0 ? t('record.summary.findings.none') : counted('record.summary.findings', findings.length)}</li>
        </ul>

        {report.open.length > 0 && (
          <Alert variant="warning" title={t('record.open.title', { count: report.openCount })}>
            <ul className="ds-record__rows">
              {report.open.map((row) => (
                <OpenItem key={row.group.id} row={row} onShow={show} />
              ))}
            </ul>
          </Alert>
        )}

        {report.vat.length > 0 && (
          <section className="ds-record__section" aria-labelledby="ds-record-vat">
            <h2 id="ds-record-vat" className="ds-decisions__heading">
              {t('record.vat.title', { count: report.vatCount })}
            </h2>
            <ul className="ds-record__rows">
              {report.vat.map((row) => (
                <VatItem key={row.key} row={row} onShow={show} />
              ))}
            </ul>
          </section>
        )}

        {report.otherCount > 0 && (
          <section className="ds-record__section" aria-labelledby="ds-record-other">
            <h2 id="ds-record-other" className="ds-decisions__heading">
              {t('record.other.title', { count: report.otherCount })}
            </h2>
            <ul className="ds-record__categories">
              {report.other.map((category) => (
                <li key={category.tier} className="ds-record__category">
                  <span>{t(hasString(profile, `record.category.${category.tier}`) ? `record.category.${category.tier}` : `shell.tier.${category.tier}`)}</span>
                  <span className="ds-decisions__muted">{category.count}</span>
                </li>
              ))}
            </ul>
            <Button hierarchy="secondary" size="sm" onClick={() => setAll(true)}>
              {t('record.other.showAll')}
            </Button>
          </section>
        )}
      </div>
    </>
  );
}

/** A group with questions left open: the question, why it matters in the tax advisor's terms, the money at risk (provisional) and a way in. */
function OpenItem({ row, onShow }: { row: OpenRow; onShow: (groupId: string) => void }) {
  const t = useT();
  const profile = useProfile();
  const text = useDecisionText();
  const { group, risk } = row;
  const question = text.question(group);
  const reasonKey = `record.open.reason.${group.kind}`;
  return (
    <li className="ds-record__row">
      <div className="ds-record__main">
        <span className="ds-record__title">
          {question}
          {group.count > 1 && (
            <Badge size="sm" color="gray">
              {t('record.open.count', { count: row.open })}
            </Badge>
          )}
        </span>
        <span className="ds-decisions__muted">{t(hasString(profile, reasonKey) ? reasonKey : 'record.open.reason.generic')}</span>
      </div>
      <div className="ds-record__money">
        {risk.kind === 'amount' ? (
          <Figure cents={risk.amount.cents} currency={risk.amount.currency} label={t('record.open.atRisk')} target={row.target} provisionalLabel={t('decisions.amount.provisional')} align="end" />
        ) : (
          <span className="ds-decisions__row-note">{t(riskNoteKey(risk.reason))}</span>
        )}
      </div>
      <Button hierarchy="secondary" size="sm" aria-label={t('record.show.label', { title: question })} onClick={() => onShow(group.id)}>
        {t('record.show')}
      </Button>
    </li>
  );
}

/** One decision that changes VAT: the subject, the result in accounting terms, the money affected, and who decided and when. */
function VatItem({ row, onShow }: { row: VatRow; onShow: (groupId: string) => void }) {
  const t = useT();
  const text = useDecisionText();
  const { books } = useAppData();
  const { group } = row;
  const params = { ...row.result.params, ...(typeof row.result.params.account === 'string' ? { account: text.account(row.result.params.account) } : {}) };
  return (
    <li className="ds-record__row">
      <div className="ds-record__main">
        <span className="ds-record__title">{row.ids.length === 1 ? <Subject decisionId={row.ids[0]} /> : t('record.vat.batch', { count: row.ids.length })}</span>
        <span className="ds-decisions__text">{t(row.result.key, params)}</span>
        <span className="ds-decisions__muted">{t('decisions.table.by', { role: text.roleName(row.by), when: text.day(row.at) })}</span>
      </div>
      <div className="ds-record__money">
        {row.amount ? (
          <Figure
            cents={row.amount.cents}
            currency={row.amount.currency}
            label={t('record.vat.affected')}
            target={riskTarget(books, group, row.ids)}
            provisionalLabel={row.provisional ? t('decisions.amount.provisional') : undefined}
            align="end"
          />
        ) : (
          <span className="ds-decisions__row-note">{t(row.noteKey)}</span>
        )}
      </div>
      <Button hierarchy="secondary" size="sm" aria-label={t('record.show.label', { title: text.question(group) })} onClick={() => onShow(group.id)}>
        {t('record.show')}
      </Button>
    </li>
  );
}
