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
import { MatchView } from './MatchView';
import { takeReviewIntroDue } from './intro';
import { Button, Icon } from '../../components';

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
  // Matching side by side (decision 165): the payments the engine couldn't place, in one view.
  const [matching, setMatching] = useState(false);
  const toMatch = groups.filter((g) => g.decisionType === 'unmatched_receipt' || g.decisionType === 'unexplained_refund').reduce((n, g) => n + progressOf(g, state.decisions).open.length, 0);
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
        back={matching ? { label: t('match.back'), onClick: () => setMatching(false) } : groupId && !intro ? { label: t('review.back.overview'), onClick: () => { go('decisions'); restart(null); } } : undefined}
        actions={intro || matching ? undefined : (
          <Button hierarchy="link-gray" size="sm" iconLeading={<Icon name="help-circle" size={16} />} onClick={() => setIntro(true)}>
            {t('reviewIntro.open')}
          </Button>
        )}
      />
      <section aria-labelledby="ds-decisions-title">
        {intro ? (
          <ReviewIntro onStart={() => setIntro(false)} onSkip={() => setIntro(false)} />
        ) : matching ? (
          <MatchView onClose={() => { setMatching(false); restart(null); }} />
        ) : (
          <>
            {toMatch > 0 && (
              <div className="ds-review-match-banner">
                <span className="ds-review-match-banner__icon" aria-hidden="true"><Icon name="bank" size={18} /></span>
                <span className="ds-review-match-banner__text">
                  <span className="ds-review-match-banner__title">{t('match.banner.title', { count: toMatch })}</span>
                  <span className="ds-review-match-banner__line">{t('match.banner.line')}</span>
                </span>
                <Button hierarchy="primary" size="sm" iconTrailing={<Icon name="arrow-right" size={14} />} onClick={() => setMatching(true)}>
                  {t('match.banner.action')}
                </Button>
              </div>
            )}
            <ReviewThread key={start.epoch} startGroupId={start.groupId} onRestart={restart} />
          </>
        )}
      </section>
    </>
  );
}
