import { createElement, useCallback, useMemo } from 'react';
import { Icon } from '../../components';
import type { CommandPaletteGroup, CommandPaletteItem } from '../../components';
import { wordsLocale } from '../../profile';
import { useApp, useAppData, useNavigator, usePermissions, useProfile, useT } from '../../app';
import { filterToJson, parseView } from '../../domain/views';
import { sendToChat } from './inbox';
import { chipsOf, isView, readingOf } from './reply';
import { useViewChat, useViewContext } from './useViewChat';

const SHOW = 'views:show';
const ASK = 'views:ask';

/**
 * The command palette's first result for a typed sentence that is a view (F18): "Show this view". When the
 * view can't simply be shown (a name that fits several partners, a role that can't open the screen) the first
 * result hands the sentence to the chat instead, which asks.
 */
export function usePaletteView(query: string, canAsk: boolean): { groups: CommandPaletteGroup[]; onSelect: (item: CommandPaletteItem) => boolean } {
  const t = useT();
  const { books } = useAppData();
  const profile = useProfile();
  const permissions = usePermissions();
  const { actions } = useApp();
  const { view: current } = useNavigator();
  const contextFor = useViewContext();
  const chat = useViewChat();

  const found = useMemo(() => {
    const sentence = query.trim();
    if (sentence.length < 3) return null;
    const parsed = parseView(sentence, contextFor(current));
    return isView(parsed) ? parsed : null;
  }, [query, contextFor, current]);

  const groups = useMemo<CommandPaletteGroup[]>(() => {
    if (!found) return [];
    const reading = readingOf(found);
    const chips = chipsOf({ books, permissions, t, locale: profile.locale, wordsLocale: wordsLocale(profile) }, reading.filter).map((chip) => chip.text);
    const simple = reading.ambiguous.length === 0 && permissions.view !== 'overview';
    if (!simple && !canAsk) return [];
    const item: CommandPaletteItem = simple
      ? { key: SHOW, label: t('views.palette.show'), description: chips.join(' · '), icon: createElement(Icon, { name: 'filter-lines', size: 20 }) }
      : { key: ASK, label: t('views.palette.ask'), description: chips.join(' · '), icon: createElement(Icon, { name: 'message-question-circle', size: 20 }) };
    return [{ key: 'views', heading: t('views.palette.heading'), items: [item] }];
  }, [found, books, permissions, t, profile, canAsk]);

  /** Returns true when the item was one of ours (and the palette should close). */
  const onSelect = useCallback(
    (item: CommandPaletteItem): boolean => {
      if (!found) return false;
      if (item.key === SHOW) {
        chat.open(filterToJson(found.filter));
        return true;
      }
      if (item.key === ASK) {
        actions.setGuideOpen(true);
        sendToChat(query.trim());
        return true;
      }
      return false;
    },
    [found, chat, actions, query],
  );
  return { groups, onSelect };
}
