import { useMemo } from 'react';
import { Alert, Button, EmptyState, StepList } from '../../components';
import type { StepListGroup } from '../../components';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { useApp, usePermissions } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { nextStep, viewOfStep } from '../../app/views';
import { useT } from '../../profile';
import { LABEL_COLOR, SECTIONS, nextOpenGroup, progressOf, sectionOf } from './model';
import { useDecisionText } from './text';

const DECISION_STEP = 3;

/**
 * The inbox: the groups as Done, Up next and Coming up, each with its urgency, its top two reasons
 * and what it waits on. For a role that can't decide, the same groups as a read-only record.
 */
export function GroupList() {
  const t = useT();
  const text = useDecisionText();
  const { groups } = useAppData();
  const { state, actions } = useApp();
  const { canDecide, view } = usePermissions();
  const { go } = useNavigator();
  const counts = useOpenCounts();
  const decisions = state.decisions;

  const decidedTotal = useMemo(() => groups.reduce((sum, group) => sum + progressOf(group, decisions).decided.length, 0), [groups, decisions]);
  const first = nextOpenGroup(groups, decisions);
  const allDone = groups.length > 0 && first === undefined;

  const sections = useMemo<StepListGroup[]>(() => {
    if (canDecide) {
      return SECTIONS.map((section) => ({
        key: section,
        title: t(`decisions.section.${section}`),
        items: groups
          .filter((group) => sectionOf(group, decisions) === section)
          .map((group) => {
            const { open } = progressOf(group, decisions);
            if (section === 'done') {
              return { key: group.id, title: text.title(group), description: t('decisions.item.done', { count: group.count }), urgencyLabel: t('decisions.item.doneLabel'), urgencyColor: 'success' as const };
            }
            const { lines, waiting } = text.reasons(group, decisions);
            const partly = open.length < group.count ? t('decisions.item.partly', { open: open.length, count: group.count }) : null;
            return {
              key: group.id,
              title: text.title(group),
              description: [partly, waiting, ...lines].filter(Boolean).join(' · '),
              urgencyLabel: t(`urgency.label.${group.label}`),
              urgencyColor: LABEL_COLOR[group.label],
              quickLabel: group.canApplyToAll && open.length > 1 ? t('decisions.quick') : undefined,
            };
          }),
      })).filter((section) => section.items.length > 0);
    }
    // The record: what is decided, and what is still open with the finance lead.
    const decided = groups.filter((group) => progressOf(group, decisions).open.length === 0);
    const rest = groups.filter((group) => progressOf(group, decisions).open.length > 0);
    return [
      {
        key: 'decided',
        title: t('decisions.record.section.decided'),
        items: decided.map((group) => {
          const last = group.decisionIds.map((id) => decisions[id].at).sort().pop()!;
          const by = [...new Set(group.decisionIds.map((id) => text.roleName(decisions[id].by)))].join(', ');
          return { key: group.id, title: text.title(group), description: t('decisions.record.item.decided', { count: group.count, role: by, when: text.day(last) }), urgencyLabel: t('decisions.record.badge.decided'), urgencyColor: 'success' as const };
        }),
      },
      {
        key: 'open',
        title: t('decisions.record.section.open', { role: text.decidingRole }),
        items: rest.map((group) => {
          const { open, decided: done } = progressOf(group, decisions);
          return {
            key: group.id,
            title: text.title(group),
            description: done.length > 0 ? t('decisions.record.item.partly', { decided: done.length, count: group.count, role: text.decidingRole }) : t('decisions.record.open', { role: text.decidingRole }),
            urgencyLabel: t(open.length < group.count ? 'decisions.record.badge.partly' : 'decisions.record.badge.open'),
            urgencyColor: 'gray' as const,
          };
        }),
      },
    ].filter((section) => section.items.length > 0);
  }, [canDecide, groups, decisions, t, text]);

  if (groups.length === 0) {
    return (
      <section className="ds-decisions" aria-labelledby="ds-decisions-title">
        <h1 id="ds-decisions-title" className="ds-decisions__title">
          {t(canDecide ? 'shell.nav.review' : 'shell.nav.record')}
        </h1>
        <EmptyState title={t('decisions.empty.title')} description={t('decisions.empty.description')} />
      </section>
    );
  }

  const next = nextStep(DECISION_STEP, view);
  const carryOn = () => {
    actions.completeStep(DECISION_STEP);
    go(next === null ? 'home' : viewOfStep(next));
  };
  const defaultOpenKey = canDecide ? (sections.find((s) => s.key !== 'done')?.key ?? sections[0]?.key) : sections[0]?.key;

  return (
    <section className="ds-decisions" aria-labelledby="ds-decisions-title">
      <header className="ds-decisions__header">
        <h1 id="ds-decisions-title" className="ds-decisions__title">
          {t(canDecide ? 'shell.nav.review' : 'shell.nav.record')}
        </h1>
        <p className="ds-decisions__lead">
          {canDecide
            ? allDone
              ? t('decisions.list.leadDone', { count: decidedTotal })
              : t('decisions.list.lead', { open: counts.total, groups: groups.filter((group) => progressOf(group, decisions).open.length > 0).length })
            : t('decisions.record.lead', { role: text.decidingRole })}
        </p>
        {!canDecide && (
          <p className="ds-decisions__muted">{t('decisions.record.progress', { decided: decidedTotal, total: groups.reduce((sum, group) => sum + group.count, 0) })}</p>
        )}
      </header>

      {state.signedOff && <Alert variant="info" title={t('decisions.signedOff')} />}

      {canDecide && allDone && (
        <EmptyState
          title={t('decisions.done.title')}
          description={t('decisions.done.description')}
          action={
            <Button hierarchy="cta" onClick={carryOn}>
              {t('decisions.done.next')}
            </Button>
          }
        />
      )}

      {canDecide && first && (
        <div className="ds-decisions__actions">
          <Button hierarchy="cta" onClick={() => go('decisions', { groupId: first.id })}>
            {t('decisions.start')}
          </Button>
        </div>
      )}

      <div className="ds-decisions__list">
        <StepList groups={sections} ariaLabel={t('decisions.list.label')} onSelect={(groupId) => go('decisions', { groupId })} defaultOpenKey={defaultOpenKey} />
      </div>
    </section>
  );
}
