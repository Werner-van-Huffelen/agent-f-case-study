import { EmptyState } from '../../components';
import { usePermissions } from '../../app/AppState';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useAppData } from '../../app/AppData';
import { useNavigator } from '../../app/Navigation';
import { useT } from '../../profile';
import { ReviewScreen } from '../review';
import { RecordDetail } from './RecordDetail';
import { RecordList } from './RecordList';
import './decisions.css';

/**
 * The decisions (F4). A role that decides gets the review, one conversation led by the agent. A role that
 * can't decide gets the decision record: the questions in their groups, read-only, one group open at a
 * time (`#/decisions/<group id>`).
 */
export function DecisionsScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { groupId, go } = useNavigator();
  const { canDecide } = usePermissions();
  if (canDecide) return <ReviewScreen />;
  if (groupId === null) return <RecordList />;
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
