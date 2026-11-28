import { useCallback, useState } from 'react';
import { EmptyState } from '../../components';
import { useAppData, useOpenCounts } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useT } from '../../profile';
import { progressOf } from '../decisions/model';
import { ReviewThread } from './ReviewThread';
import { ReviewIntro } from './ReviewIntro';
import { takeReviewIntroDue } from './intro';
import { Button, Icon, Tabs } from '../../components';
import { ChangesView } from './ChangesView';

/** The review (Q15): the page header and the conversation. `#/decisions/<group>` starts the conversation at that group. */
export function ReviewScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { groupId, go } = useNavigator();
  const { state } = useApp();
  const counts = useOpenCounts();
  // A new epoch starts the conversation again, at the group the address names.
  const [start, setStart] = useState<{ epoch: number; groupId: string | null }>({ epoch: 0, groupId });
  // How the review works (decision 158): once, the first time the review opens after the onboarding; the header link brings it back.
  const [intro, setIntro] = useState(() => takeReviewIntroDue());
  const [tab, setTab] = useState<'conversation' | 'changes'>('conversation');
  const changeCount = Object.keys(state.decisions).length + state.rules.length + (state.added?.length ?? 0);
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
        back={groupId && !intro ? { label: t('review.back.overview'), onClick: () => { go('decisions'); restart(null); } } : undefined}
        // The review's two views in the header (decision 183); help as an icon left of the search.
        tabs={intro ? undefined : (
          <Tabs
            ariaLabel={t('changes.tabs')}
            items={[
              { key: 'conversation', label: t('changes.tab.conversation') },
              { key: 'changes', label: t('changes.tab.changes', { count: changeCount }) },
            ]}
            value={tab}
            onChange={(key) => setTab(key as 'conversation' | 'changes')}
          />
        )}
        toolsStart={intro ? undefined : (
          <Button hierarchy="secondary" size="sm" iconOnly iconLeading={<Icon name="help-circle" size={16} />} aria-label={t('reviewIntro.open')} title={t('reviewIntro.open')} onClick={() => setIntro(true)} />
        )}
      />
      <section className="ds-review-host" aria-labelledby="ds-decisions-title">
        {intro ? (
          <ReviewIntro onStart={() => setIntro(false)} onSkip={() => setIntro(false)} />
        ) : tab === 'changes' ? (
          <ChangesView
            onBack={() => setTab('conversation')}
            onChange={(id) => {
              setTab('conversation');
              go('decisions', { groupId: id });
              restart(id);
            }}
          />
        ) : (
          <ReviewThread key={start.epoch} startGroupId={start.groupId} onRestart={restart} />
        )}
      </section>
    </>
  );
}
