import { EmptyState } from '../../components';
import { useApp, usePermissions } from '../../app/AppState';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useAppData } from '../../app/AppData';
import { useNavigator } from '../../app/Navigation';
import { useT } from '../../profile';
import { ReviewScreen } from '../review';
import { RecordDetail } from './RecordDetail';
import { RecordList } from './RecordList';
import { RecordPending, RecordReport } from './RecordReport';
import './decisions.css';

/**
 * The decisions (F4). A role that decides gets the review, one conversation led by the agent. A role that
 * can't decide gets the decision record, read-only: for a role that reads the books (the tax advisor) the
 * hand-over report after sign-off, before it only the progress (decisions 124 and 125); for any other the list of
 * groups. One group opens at a time (`#/decisions/<group id>`).
 */
export function DecisionsScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { groupId, go } = useNavigator();
  const { canDecide, view } = usePermissions();
  const { state } = useApp();
  if (canDecide) return <ReviewScreen />;
  // A role that reads the books gets the audit report once the books are signed off, and until then only the progress.
  const report = view === 'books' && groups.length > 0;
  if (report && !state.signedOff) return <RecordPending />;
  if (groupId === null) return report ? <RecordReport /> : <RecordList />;
  const group = groups.find((candidate) => candidate.id === groupId);
  if (!group) {
    return (
      <>
        <ScreenHeader title={t('shell.nav.record')} back={{ label: t('decisions.detail.back'), onClick: () => go('decisions') }} />
        <section className="ds-decisions">
          <EmptyState title={t('decisions.missing.title')} description={t('decisions.missing.description')} />
        </section>
      </>
    );
  }
  return <RecordDetail key={group.id} group={group} />;
}
