import { Button, EmptyState } from '../../components';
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
  if (groupId === null) return <GroupList />;
  const group = groups.find((candidate) => candidate.id === groupId);
  if (!group) {
    return (
      <section className="ds-decisions">
        <EmptyState
          title={t('decisions.missing.title')}
          description={t('decisions.missing.description')}
          action={
            <Button hierarchy="secondary" onClick={() => go('decisions')}>
              {t('decisions.detail.back')}
            </Button>
          }
        />
      </section>
    );
  }
  return (
    <div className="ds-decisions">
      <GroupDetail key={group.id} group={group} />
    </div>
  );
}
