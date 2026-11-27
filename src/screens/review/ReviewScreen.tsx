import { useCallback, useState } from 'react';
import { EmptyState } from '../../components';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useT } from '../../profile';
import { progressOf } from '../decisions/model';
import { ReviewThread } from './ReviewThread';

/** The review (Q15): the page header and the conversation. `#/decisions/<group>` starts the conversation at that group. */
export function ReviewScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { groupId, go } = useNavigator();
  const { state } = useApp();
  const counts = useOpenCounts();
  // A new epoch starts the conversation again, at the group the address names.
  const [start, setStart] = useState<{ epoch: number; groupId: string | null }>({ epoch: 0, groupId });
  const restart = useCallback((next: string | null) => setStart((before) => ({ epoch: before.epoch + 1, groupId: next })), []);

  const openGroups = groups.filter((group) => progressOf(group, state.decisions).open.length > 0).length;
  const subtitle = counts.total === 0 ? t('decisions.list.leadDone') : t('decisions.list.lead', { open: counts.total, groups: openGroups });
  if (groups.length === 0) {
    return (
      <>
        <ScreenHeader title={t('shell.nav.review')} titleId="ds-decisions-title" />
        <section className="ds-decisions" aria-labelledby="ds-decisions-title">
          <EmptyState title={t('decisions.empty.title')} description={t('decisions.empty.description')} />
        </section>
      </>
    );
  }
  return (
    <>
      <ScreenHeader
        title={t('shell.nav.review')}
        titleId="ds-decisions-title"
        subtitle={subtitle}
        // Back to the overview (decision 120): the briefing at the start of the conversation.
        back={groupId ? { label: t('review.back.overview'), onClick: () => { go('decisions'); restart(null); } } : undefined}
      />
      <section aria-labelledby="ds-decisions-title">
        <ReviewThread key={start.epoch} startGroupId={start.groupId} onRestart={restart} />
      </section>
    </>
  );
}
