import { createElement, useCallback, useMemo } from 'react';
import { Icon } from '../../components';
import type { NavItem } from '../../components';
import { useApp, usePermissions, useT } from '../../app';
import { canOpenSaved, useViewChat } from './useViewChat';

const PREFIX = 'view:';

/** "My views" in the sidebar (F18): the views this person saved, each opening its screen with its filter, each removable. */
export function useMyViews(): { items: NavItem[]; isMine: (key: string) => boolean; open: (key: string) => void } {
  const t = useT();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const chat = useViewChat();
  const saved = state.role === null ? [] : (state.savedViews[state.role] ?? []);

  const items = useMemo<NavItem[]>(
    () =>
      saved
        .filter((view) => canOpenSaved(view.filter, permissions.view))
        .map((view) => ({
          key: `${PREFIX}${view.id}`,
          label: view.label,
          icon: createElement(Icon, { name: 'bookmark', size: 20 }),
          section: t('views.mine.heading'),
          action: { label: t('views.mine.remove', { name: view.label }), icon: createElement(Icon, { name: 'trash-01', size: 16 }), onPress: () => actions.deleteView(view.id) },
        })),
    [saved, permissions.view, t, actions],
  );

  const isMine = useCallback((key: string) => key.startsWith(PREFIX), []);
  const open = useCallback(
    (key: string) => {
      const view = saved.find((candidate) => `${PREFIX}${candidate.id}` === key);
      if (view) chat.open(view.filter);
    },
    [saved, chat],
  );
  return { items, isMine, open };
}
