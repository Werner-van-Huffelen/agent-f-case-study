import { Button } from '../../components';
import { useApp, usePermissions } from '../../app/AppState';
import { useAppData } from '../../app/AppData';
import { ViewPlaceholder } from '../../app/ViewPlaceholder';
import { useT } from '../../profile';

/**
 * Placeholder until the decisions screen is built. It shows how the store is used: a role that can
 * decide gets a button that answers the first group with the engine's suggestion, and an undo; a role
 * that can't gets a sentence and no buttons.
 */
export function DecisionsScreen() {
  const t = useT();
  const { groups } = useAppData();
  const { state, actions } = useApp();
  const { canDecide } = usePermissions();

  const answered = Object.keys(state.decisions);
  const total = groups.reduce((sum, group) => sum + group.count, 0);
  const next = groups.find((group) => group.canApplyToAll && group.suggestedOption !== null && group.decisionIds.some((id) => !(id in state.decisions)));
  const lastAt = answered.map((id) => state.decisions[id].at).sort().pop();

  return (
    <ViewPlaceholder view="decisions">
      <div className="ds-app__placeholder-actions">
        <p className="ds-app__note">{t('shell.placeholder.decisions.progress', { done: answered.length, total })}</p>
        {canDecide && next && (
          <Button hierarchy="secondary" onClick={() => actions.decide(next.decisionIds.filter((id) => !(id in state.decisions)), next.suggestedOption as string, next.id)}>
            {t('shell.placeholder.decide')}
          </Button>
        )}
        {canDecide && lastAt !== undefined && !state.signedOff && (
          <Button hierarchy="link-gray" onClick={() => actions.undo(answered.filter((id) => state.decisions[id].at === lastAt))}>
            {t('shell.placeholder.undo')}
          </Button>
        )}
        {!canDecide && <p className="ds-app__note">{t('shell.placeholder.readonly')}</p>}
      </div>
    </ViewPlaceholder>
  );
}
