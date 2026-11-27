import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, Button, CommandPalette, Icon, SidebarNavigation, useCommandPaletteShortcut } from '../components';
import type { NavItem } from '../components';
import { useT } from '../profile';
import agentFLogoMark from './assets/agent-f-mark.png';
import { useAppData, useOpenCounts } from './AppData';
import { useApp, usePermissions } from './AppState';
import { useNavigator } from './Navigation';
import { NotAvailable } from './NotAvailable';
import { RoleSwitcher } from './RoleSwitcher';
import { PageChromeProvider } from './ScreenHeader';
import { ProfileNoticeAlert } from './ProfileNoticeAlert';
import { SCREENS } from './screens';
import { VIEW_TITLE_KEYS } from './titles';
import { canOpenView, stepOfView, stepsFor, viewOfStep } from './views';
import type { View } from './views';
import { GuidePanel } from '../screens/guide';
import { LineagePanel } from '../screens/lineage';
import { requestComposerFocus } from '../screens/review/focus';

/** The views where the guide floats over the content instead of sitting beside it. */
const FLOATING_GUIDE_VIEWS: readonly View[] = ['home', 'welcome'];

/** Below this window width, opening the guide collapses the sidebar by itself (Q6). */
export const WIDE_WINDOW = 1920;

/** Whether the window is narrower than `limit` px, following resizes. */
function useNarrowerThan(limit: number): boolean {
  const read = () => typeof window !== 'undefined' && window.innerWidth < limit;
  const [narrow, setNarrow] = useState(read);
  useEffect(() => {
    const onResize = () => setNarrow(read());
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [limit]);
  return narrow;
}

/** The product frame around every screen but the welcome: sidebar, top bar, the screen and the right-hand panel. */
export function Shell() {
  const t = useT();
  const { company, groups } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { view, groupId, panel: navigatorPanel, go, closePanel, toggleGuide } = useNavigator();
  const counts = useOpenCounts();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  useCommandPaletteShortcut(() => setPaletteOpen((open) => !open));

  // The review is a conversation of its own, so the guide's panel doesn't open beside it; "Ask your guide"
  // takes the person to the conversation's composer instead (Q15).
  const inReview = view === 'decisions' && permissions.canDecide;
  const panel = inReview && navigatorPanel?.type === 'guide' ? null : navigatorPanel;

  // The sidebar: collapsed by the customer's own choice, or by itself while the guide is open in a window
  // narrower than 1920px. A choice made during the automatic collapse wins until the guide closes.
  const narrow = useNarrowerThan(WIDE_WINDOW);
  const autoCollapsed = state.guideOpen && narrow && !inReview;
  const sidebarCollapsed = autoCollapsed ? (state.sidebarGuideChoice ?? true) : state.sidebarCollapsed;
  const { toggleSidebar } = actions;
  const toggleSidebarNow = useCallback(() => toggleSidebar(autoCollapsed), [toggleSidebar, autoCollapsed]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key === '\\') {
        event.preventDefault();
        toggleSidebarNow();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [toggleSidebarNow]);

  const roleView = permissions.view;
  const viewTitle = t(view === 'decisions' ? (permissions.canDecide ? 'shell.nav.review' : 'shell.nav.record') : VIEW_TITLE_KEYS[view]);

  // Being on a screen means having reached its step.
  const { reachStep } = actions;
  useEffect(() => {
    const step = stepOfView(view);
    if (step >= 0) reachStep(step);
  }, [view, reachStep]);

  // The page's title follows the screen, and focus moves to the content when the screen changes.
  useEffect(() => {
    document.title = `${viewTitle} · ${company}`;
  }, [viewTitle, company]);
  const firstRender = useRef(true);
  const lastView = useRef(view);
  useEffect(() => {
    const viewChanged = lastView.current !== view;
    lastView.current = view;
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    // The review moves its own address from question to question and takes care of its own focus.
    if (!viewChanged && inReview) return;
    document.querySelector<HTMLElement>('main')?.focus();
  }, [view, groupId, inReview]);

  const { doNow, next: nextOpen } = useMemo(() => {
    const open = { doNow: 0, next: 0 };
    for (const group of groups) for (const question of group.questions) if (!(question.decisionId in state.decisions)) {
      if (question.label === 'doNow') open.doNow += 1;
      else if (question.label === 'next') open.next += 1;
    }
    return open;
  }, [groups, state.decisions]);
  const decidedCount = Object.keys(state.decisions).length;

  const items = useMemo<NavItem[]>(() => {
    const list: NavItem[] = [{ key: 'home', label: t('shell.nav.home'), icon: <Icon name="home-01" size={20} /> }];
    const add = (key: View, icon: string, section?: string) => {
      if (canOpenView(roleView, key)) list.push({ key, label: t(VIEW_TITLE_KEYS[key]), icon: <Icon name={icon} size={20} />, section: section ? t(section) : undefined });
    };
    if (canOpenView(roleView, 'decisions')) {
      const canDecide = permissions.canDecide;
      list.push({
        key: 'decisions',
        label: t(canDecide ? 'shell.nav.review' : 'shell.nav.record'),
        icon: <Icon name="inbox-01" size={20} />,
        badgeTone: canDecide && doNow > 0 ? 'error' : canDecide && nextOpen > 0 ? 'warning' : 'gray',
        compactBadge: canDecide ? (doNow > 0 ? doNow : counts.total) : decidedCount,
        badge: canDecide ? (doNow > 0 ? t('shell.nav.review.doNow', { count: doNow }) : t('shell.nav.review.open', { count: counts.total })) : t('shell.nav.record.decided', { count: decidedCount }),
      });
    }
    add('books', 'file-02', 'shell.nav.section.books');
    add('bank', 'bank', 'shell.nav.section.books');
    add('accounts', 'list', 'shell.nav.section.books');
    add('customers', 'users-01', 'shell.nav.section.contacts');
    add('suppliers', 'truck-01', 'shell.nav.section.contacts');
    add('vat', 'receipt-check', 'shell.nav.section.reports');
    return list;
  }, [t, roleView, permissions.canDecide, doNow, nextOpen, decidedCount, counts.total]);

  const currentKey = view;

  const onItemClick = (key: string) => go(key as View);

  // "Getting started n of N": the steps this role has, and the one to do next.
  const steps = stepsFor(roleView);
  const done = steps.filter((step) => state.completed.includes(step)).length;
  const nextToDo = steps.find((step) => !state.completed.includes(step));

  // What every page header shares: search that opens the palette, and the guide button.
  const guideShown = panel?.type === 'guide';
  const chrome = useMemo(
    () => ({
      search: { label: t('shell.search.label'), shortcut: t('shell.search.shortcut'), onOpen: () => setPaletteOpen(true) },
      guide: { label: t(guideShown ? 'shell.guide.close' : 'shell.guide.open'), pressed: guideShown, onToggle: inReview ? requestComposerFocus : toggleGuide },
    }),
    [t, guideShown, toggleGuide, inReview],
  );

  const Screen = SCREENS[view];
  // Where the panel sits, per view (decision #75): the guide floats over the content on the home and the
  // welcome, and sits beside it everywhere else. The lineage always sits beside it.
  const panelPlacement = guideShown && FLOATING_GUIDE_VIEWS.includes(view) ? 'floating' : 'side';

  return (
    <>
      <AppShell
        sidebarLandmark={false}
        sidebarCollapsed={sidebarCollapsed}
        sidebarLabel={t('shell.sidebar.label')}
        sidebar={
          <SidebarNavigation
            logo={
              <span className="ds-app__brand">
                <img className="ds-app__brand-mark" src={agentFLogoMark} alt={t('shell.brand.logoAlt')} />
                {!sidebarCollapsed && <span className="ds-app__brand-company">{company}</span>}
              </span>
            }
            collapsed={sidebarCollapsed}
            onCollapsedChange={toggleSidebarNow}
            collapseLabel={t(sidebarCollapsed ? 'shell.sidebar.expand' : 'shell.sidebar.collapse')}
            collapseShortcut={t('shell.sidebar.shortcut')}
            items={items}
            currentKey={currentKey}
            onItemClick={onItemClick}
            featuredCard={
              nextToDo === undefined
                ? undefined
                : {
                    title: t('shell.progress.title'),
                    showCloseButton: false,
                    progress: done,
                    progressMax: steps.length,
                    progressLabel: t('shell.progress.label', { done, total: steps.length }),
                    children: (
                      <Button hierarchy="link-color" size="sm" onClick={() => go(viewOfStep(nextToDo))}>
                        {t('shell.progress.next', { step: t(`onboarding.step${nextToDo}.title`) })}
                      </Button>
                    ),
                  }
            }
            footer={
              <div className="ds-app__sidebar-footer">
                <RoleSwitcher collapsed={sidebarCollapsed} />
              </div>
            }
          />
        }
        skipLabel={t('shell.skip')}
        panelPlacement={panelPlacement}
        panelLabel={panel?.type === 'lineage' ? t('shell.panel.lineage') : t('shell.panel.guide')}
        panel={
          panel?.type === 'lineage' ? <LineagePanel target={panel.target} onClose={closePanel} /> : panel?.type === 'guide' ? <GuidePanel onClose={closePanel} /> : undefined
        }
      >
        <PageChromeProvider value={chrome}>
          <div className="ds-app__view">
            <ProfileNoticeAlert />
            {canOpenView(roleView, view) ? <Screen /> : <NotAvailable />}
          </div>
        </PageChromeProvider>
      </AppShell>
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        title={t('shell.palette.title')}
        query={query}
        onQueryChange={setQuery}
        placeholder={t('shell.palette.placeholder')}
        groups={[]}
        onSelect={() => setPaletteOpen(false)}
        emptyText={t('shell.palette.empty')}
        hints={[
          { keys: '↑↓', label: t('shell.palette.hint.move') },
          { keys: '↵', label: t('shell.palette.hint.open') },
          { keys: 'Esc', label: t('shell.palette.hint.close') },
        ]}
      />
    </>
  );
}
