import { Alert, Badge, EmptyState } from '../../components';
import { useAppData } from '../../app/AppData';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { useT } from '../../profile';
import { doneGroups } from './focus';
import { decidedClusters, progressOf } from './model';
import { PrioritySection } from './PriorityList';
import { useDecisionText } from './text';

interface RecordListProps {
  /**
   * Every decision and nothing that is still open (the report's "Show all"): the groups with at least one
   * answer, each with who decided and when. Needs `onBack`, which leads back to the report.
   */
  decidedOnly?: boolean;
  onBack?: () => void;
}

/**
 * The decision record: what was decided and by whom, and what is still open with the person who decides.
 * Read-only, so no row answers anything. The people who decide use the review thread. For a role that reads
 * the books it is the report's full list, without the open section.
 */
export function RecordList({ decidedOnly = false, onBack }: RecordListProps = {}) {
  const t = useT();
  const text = useDecisionText();
  const { groups } = useAppData();
  const { state } = useApp();
  const { go } = useNavigator();
  const decisions = state.decisions;
  const open = (groupId: string) => go('decisions', { groupId });

  const title = t('shell.nav.record');
  if (groups.length === 0) {
    return (
      <>
        <ScreenHeader title={title} titleId="ds-decisions-title" />
        <section className="ds-decisions" aria-labelledby="ds-decisions-title">
          <EmptyState title={t('decisions.empty.title')} description={t('decisions.empty.description')} />
        </section>
      </>
    );
  }

  const done = decidedOnly ? groups.filter((group) => progressOf(group, decisions).decided.length > 0) : doneGroups(groups, decisions);
  /** Who decided a group, and when, in place of the money and the score. */
  const decidedDetail = (group: (typeof groups)[number]) => {
    const cluster = decidedClusters(group, decisions)[0];
    return cluster ? <span className="ds-decisions__muted">{t('decisions.table.by', { role: text.roleName(cluster.by), when: text.day(cluster.at) })}</span> : <span />;
  };

  return (
    <>
      <ScreenHeader
        title={title}
        titleId="ds-decisions-title"
        subtitle={t('decisions.record.lead')}
        back={decidedOnly && onBack ? { label: t('record.all.back'), onClick: onBack } : undefined}
      />
      <section className="ds-decisions" aria-labelledby="ds-decisions-title">
        {state.signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}
        <PrioritySection
          title={t('decisions.record.section.decided')}
          color="success"
          groups={done}
          decisions={decisions}
          onOpen={open}
          showWaiting={false}
          detail={decidedDetail}
          badge={(group) => (
            <Badge size="sm" color={decidedOnly && progressOf(group, decisions).open.length > 0 ? 'gray' : 'success'}>
              {t(decidedOnly && progressOf(group, decisions).open.length > 0 ? 'decisions.record.badge.partly' : 'decisions.record.badge.decided')}
            </Badge>
          )}
        />
        {!decidedOnly && (
        <PrioritySection
          title={t('decisions.record.section.open', { role: text.decidingRole })}
          color="gray"
          groups={groups.filter((group) => progressOf(group, decisions).open.length > 0)}
          decisions={decisions}
          onOpen={open}
          showWaiting={false}
          detail={() => <span />}
          badge={(group) => (
            <Badge size="sm" color="gray">
              {t(progressOf(group, decisions).open.length < group.count ? 'decisions.record.badge.partly' : 'decisions.record.badge.open')}
            </Badge>
          )}
        />
        )}
      </section>
    </>
  );
}
