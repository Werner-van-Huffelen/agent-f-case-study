import { Alert, Badge, EmptyState } from '../../components';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { nextStep, viewOfStep } from '../../app/views';
import { useT } from '../../profile';
import { FocusCard } from './FocusCard';
import { URGENCY_SECTIONS, doneGroups, focusOf, groupsOf } from './focus';
import { LABEL_COLOR, decidedClusters, nextOpenGroup, progressOf } from './model';
import { PrioritySection } from './PriorityList';
import { useDecisionText } from './text';

const DECISION_STEP = 3;

/**
 * The inbox (Q9): a card with what to do now, then one list in the order of the urgency score, in
 * the sections Do now, Next and Can wait, and a collapsed Done. For a role that can't decide, the same
 * list as a read-only record of what was decided and what is still open.
 */
export function GroupList() {
  const t = useT();
  const text = useDecisionText();
  const { groups, rules } = useAppData();
  const { state, actions } = useApp();
  const { canDecide, view } = usePermissions();
  const { go } = useNavigator();
  const counts = useOpenCounts();
  const decisions = state.decisions;

  const first = nextOpenGroup(groups, decisions);
  const allDone = groups.length > 0 && first === undefined;
  const open = (groupId: string) => go('decisions', { groupId });

  const title = t(canDecide ? 'shell.nav.review' : 'shell.nav.record');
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

  const next = nextStep(DECISION_STEP, view);
  const carryOn = () => {
    actions.completeStep(DECISION_STEP);
    go(next === null ? 'home' : viewOfStep(next));
  };

  const subtitle = canDecide
    ? allDone
      ? t('decisions.list.leadDone')
      : t('decisions.list.lead', { open: counts.total, groups: groups.filter((group) => progressOf(group, decisions).open.length > 0).length })
    : t('decisions.record.lead');

  const done = doneGroups(groups, decisions);
  /** Who decided a group, and when, in place of the money and the score. */
  const decidedDetail = (group: (typeof groups)[number]) => {
    const cluster = decidedClusters(group, decisions)[0];
    return cluster ? <span className="ds-decisions__muted">{t('decisions.table.by', { role: text.roleName(cluster.by), when: text.day(cluster.at) })}</span> : <span />;
  };

  return (
    <>
      <ScreenHeader title={title} titleId="ds-decisions-title" subtitle={subtitle} />
      <section className="ds-decisions" aria-labelledby="ds-decisions-title">
        {state.signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}

        {canDecide ? (
          <>
            {!state.signedOff && <FocusCard focus={focusOf(groups, decisions, rules)} onStart={open} onContinue={carryOn} />}
            {URGENCY_SECTIONS.map((section) => {
              const list = groupsOf(groups, decisions, section);
              return list.length === 0 ? null : (
                <PrioritySection
                  key={section}
                  title={t(`urgency.label.${section}`)}
                  color={LABEL_COLOR[section]}
                  groups={list}
                  decisions={decisions}
                  onOpen={open}
                  badge={(group) =>
                    progressOf(group, decisions).open.every((id) => id in state.waiting) ? (
                      <Badge size="sm" color="blue">
                        {t('decisions.waiting.badge')}
                      </Badge>
                    ) : group.canApplyToAll && group.count > 1 ? (
                      <Badge size="sm" color="blue-light">
                        {t('decisions.quick')}
                      </Badge>
                    ) : null
                  }
                />
              );
            })}
            {done.length > 0 && (
              <PrioritySection
                title={t('decisions.section.done')}
                color="success"
                groups={done}
                decisions={decisions}
                onOpen={open}
                showWaiting={false}
                collapsed
                detail={decidedDetail}
                badge={() => (
                  <Badge size="sm" color="success">
                    {t('decisions.item.doneLabel')}
                  </Badge>
                )}
              />
            )}
          </>
        ) : (
          <>
            <PrioritySection
              title={t('decisions.record.section.decided')}
              color="success"
              groups={done}
              decisions={decisions}
              onOpen={open}
              showWaiting={false}
              detail={decidedDetail}
              badge={() => (
                <Badge size="sm" color="success">
                  {t('decisions.record.badge.decided')}
                </Badge>
              )}
            />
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
          </>
        )}
      </section>
    </>
  );
}
