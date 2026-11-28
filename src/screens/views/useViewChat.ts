import { useCallback, useMemo, useRef } from 'react';
import { wordsLocale } from '../../profile';
import { canOpenView, useApp, useAppData, useNavigator, useOpenCounts, usePermissions, useProfile, useT, useToday } from '../../app';
import type { View } from '../../app';
import { filterFromJson, parseView } from '../../domain/views';
import type { ViewContext, ViewFilter } from '../../domain/views';
import { planScreen } from './plan';
import { buildReply, isView, nothingReply, readingOf, withPartner } from './reply';
import type { Reading, ReplyEnv, ViewReply } from './reply';
import { VIEW_OF_TARGET, targetOfView } from './targets';

export interface ViewChat {
  /** The sentence as a view, or null when no part of it is one. Sets the screen's filter when the view is on this screen. */
  answer: (sentence: string) => ViewReply | null;
  /** The reply to a sentence nothing could be made of. */
  nothing: (sentence: string) => ViewReply;
  /** Answers a question ("which Schneider?") with one partner, and sets the view when nothing is left to ask. */
  choose: (reply: ViewReply, partnerId: string) => ViewReply;
  /** Answers a question with every partner that fits ("all of them", decision 209), and asks the next name, if any. */
  chooseAll: (reply: ViewReply) => ViewReply;
  /** Goes to the screen of a reply with its filter set. */
  show: (reply: ViewReply) => void;
  /** Goes to the screen of a saved view (the filter as text). */
  open: (filter: string) => void;
  save: (reply: ViewReply) => void;
  isSaved: (reply: ViewReply) => boolean;
}

/** The parser's context from the books, the profile and the screen the person is on. */
export function useViewContext(): (screen: View) => ViewContext {
  const { books } = useAppData();
  const profile = useProfile();
  const today = useToday();
  return useCallback(
    (screen) => ({
      partners: books.partners,
      accounts: books.accounts,
      locale: profile.locale,
      profileWords: profile.vocabulary,
      today: today(),
      screen: targetOfView(screen),
    }),
    [books, profile, today],
  );
}

/**
 * What the chat overlay does with a sentence (F18, decision 118): run it through the parser with the current screen as
 * context, set the screen's typed filter when the view is on this screen, and say what it understood. A
 * sentence for another screen is offered, not carried out; a name that fits several partners is asked, never chosen.
 */
export function useViewChat(): ViewChat {
  const t = useT();
  const profile = useProfile();
  const { books } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { view: current, go } = useNavigator();
  const contextFor = useViewContext();
  const counter = useRef(0);

  const settled = useMemo(() => new Set([...Object.keys(state.decisions), ...Object.keys(state.waiting)]), [state.decisions, state.waiting]);
  const openQuestions = useOpenCounts().total;
  const env = useMemo<ReplyEnv>(
    () => ({ books, permissions, t, locale: profile.locale, wordsLocale: wordsLocale(profile), settled, openQuestions }),
    [books, permissions, t, profile, settled, openQuestions],
  );
  const mine = state.role === null ? [] : (state.savedViews[state.role] ?? []);

  const reply = useCallback(
    (sentence: string, reading: Reading): ViewReply => {
      const built = buildReply(env, (counter.current += 1), sentence, reading);
      // Typed on the screen it is about: set the filter now, so the screen shows the chips. Not before a question is answered.
      if (built.view === current && built.canOpen && built.question === null) {
        const plan = planScreen(filterFromJson(built.filter), books.baseCurrency);
        if (plan.apply) {
          plan.apply();
          return { ...built, applied: true };
        }
      }
      return built;
    },
    [env, current, books.baseCurrency],
  );

  const answer = useCallback<ViewChat['answer']>(
    (sentence) => {
      const parsed = parseView(sentence, contextFor(current));
      return isView(parsed) ? reply(sentence, readingOf(parsed)) : null;
    },
    [contextFor, current, reply],
  );

  const nothing = useCallback<ViewChat['nothing']>(
    (sentence) => {
      const parsed = parseView(sentence, contextFor(current));
      return nothingReply((counter.current += 1), sentence, parsed.unknown, parsed.target);
    },
    [contextFor, current],
  );

  const choose = useCallback<ViewChat['choose']>(
    (previous, partnerId) => {
      const filter: ViewFilter = withPartner(filterFromJson(previous.filter), partnerId);
      // The answered name is done; the ones after it (`later`) are asked next, in order.
      return reply(previous.sentence, { target: previous.target, filter, unknown: previous.unknown, ambiguous: previous.later });
    },
    [reply],
  );

  const chooseAll = useCallback<ViewChat['chooseAll']>(
    (previous) => {
      const ids = previous.question?.candidates.map((c) => c.id) ?? [];
      const filter: ViewFilter = ids.reduce((f, id) => withPartner(f, id), filterFromJson(previous.filter));
      return reply(previous.sentence, { target: previous.target, filter, unknown: previous.unknown, ambiguous: previous.later });
    },
    [reply],
  );

  const open = useCallback(
    (filterJson: string) => {
      const filter = filterFromJson(filterJson);
      const view = VIEW_OF_TARGET[filter.target];
      planScreen(filter, books.baseCurrency).apply?.();
      go(view);
    },
    [books.baseCurrency, go],
  );

  const show = useCallback((r: ViewReply) => open(r.filter), [open]);

  const save = useCallback((r: ViewReply) => actions.saveView(r.label, r.filter), [actions]);
  const isSaved = useCallback((r: ViewReply) => mine.some((saved) => saved.filter === r.filter), [mine]);

  return { answer, nothing, choose, chooseAll, show, open, save, isSaved };
}

/** Whether the role may open the screen a saved view belongs to. */
export function canOpenSaved(filterJson: string, roleView: Parameters<typeof canOpenView>[0]): boolean {
  try {
    return canOpenView(roleView, VIEW_OF_TARGET[filterFromJson(filterJson).target]);
  } catch {
    return false;
  }
}
