import { EmptyState } from '../../components';
import { usePermissions } from '../../app/AppState';
import { ScreenHeader } from '../../app/ScreenHeader';
import { useAppData } from '../../app/AppData';
import { useNavigator } from '../../app/Navigation';
import { useT } from '../../profile';
import { GroupDetail } from './GroupDetail';
import { GroupList } from './GroupList';
import './decisions.css';

/**
 * The inbox (F4): the questions in their groups, ordered by consequence, and one group open at a time
 * (`#/decisions/<group id>`). A role that can't decide gets the same screen as a read-only record.
 */
export function DecisionsScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { groupId, go } = useNavigator();
  const { canDecide } = usePermissions();
  if (groupId === null) return <GroupList />;
  const group = groups.find((candidate) => candidate.id === groupId);
  if (!group) {
    return (
      <>
        <ScreenHeader title={t(canDecide ? 'shell.nav.review' : 'shell.nav.record')} back={{ label: t('decisions.detail.back'), onClick: () => go('decisions') }} />
        <section className="ds-decisions">
          <EmptyState title={t('decisions.missing.title')} description={t('decisions.missing.description')} />
        </section>
      </>
    );
  }
  return <GroupDetail key={group.id} group={group} />;
}
