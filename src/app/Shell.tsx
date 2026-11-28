import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, Button, CommandPalette, Icon, SidebarNavigation, useCommandPaletteShortcut } from '../components';
import type { NavItem } from '../components';
import { useT } from '../profile';
import agentFLogoMark from './assets/agent-f-mark.png';
import { useAppData, useOpenCounts } from './AppData';
import { useApp, usePermissions } from './AppState';
import { useNavigator } from './Navigation';
import { NotAvailable } from './NotAvailable';
import { Onboarding } from '../screens/onboarding/Onboarding';
import { RoleSwitcher } from './RoleSwitcher';
import { PageChromeProvider } from './ScreenHeader';
import { ProfileNoticeAlert } from './ProfileNoticeAlert';
import { SCREENS } from './screens';
import { VIEW_TITLE_KEYS } from './titles';
import { canOpenView, stepOfView, stepsFor, viewOfStep } from './views';
import type { View } from './views';
import { LineagePanel } from '../screens/lineage';
import { ChatOverlay, useMyViews, usePaletteView } from '../screens/views';

/** The product frame around every screen but the welcome: sidebar, top bar, the screen and the right-hand panel. */
export function Shell() {
  const t = useT();
  const { company, groups } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { view, groupId, panel, go, closePanel } = useNavigator();
  const counts = useOpenCounts();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  useCommandPaletteShortcut(() => setPaletteOpen((open) => !open));
  const myViews = useMyViews();

  // The review is a conversation of its own, so the guide's chat overlay isn't shown there; "Ask your guide"
  // takes the person to the conversation's composer instead (Q15).
  const inReview = view === 'decisions' && permissions.canDecide;
  const overlayOpen = state.guideOpen && !inReview;
  const paletteViews = usePaletteView(query, !inReview);

  // The sidebar is collapsed or open by the customer's own choice. The chat floats over the content, so it
  // never needs the room (it replaced the side panel that did, decision 118).
  const sidebarCollapsed = state.sidebarCollapsed;
  const { toggleSidebar } = actions;
  const toggleSidebarNow = useCallback(() => toggleSidebar(), [toggleSidebar]);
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
      // After sign-off nothing can be answered here any more: no urgency, no count (decision 170).
      const signed = state.signedOff !== null;
      list.push({
        key: 'decisions',
        label: t(canDecide ? 'shell.nav.review' : 'shell.nav.record'),
        icon: <Icon name="inbox-01" size={20} />,
        ...(canDecide && signed
          ? {}
          : {
              badgeTone: canDecide && doNow > 0 ? 'error' : canDecide && nextOpen > 0 ? 'warning' : 'gray',
              compactBadge: canDecide ? (doNow > 0 ? doNow : counts.total) : decidedCount,
              badge: canDecide ? (doNow > 0 ? t('shell.nav.review.doNow', { count: doNow }) : t('shell.nav.review.open', { count: counts.total })) : t('shell.nav.record.decided', { count: decidedCount }),
            }),
      });
    }
    add('books', 'file-02', 'shell.nav.section.books');
    add('bank', 'bank', 'shell.nav.section.books');
    add('accounts', 'list', 'shell.nav.section.books');
    add('customers', 'users-01', 'shell.nav.section.contacts');
    add('suppliers', 'truck-01', 'shell.nav.section.contacts');
    add('vat', 'receipt-check', 'shell.nav.section.reports');
    add('handover', 'check-circle', 'shell.nav.section.reports');
    return [...list, ...myViews.items];
  }, [t, roleView, permissions.canDecide, doNow, nextOpen, decidedCount, counts.total, myViews.items, state.signedOff]);

  // The arrival is home's first showing (decision 145), so Home stays marked while it plays.
  const currentKey = view === 'arrival' ? 'home' : view;

  const { isMine, open: openMine } = myViews;
  const onItemClick = (key: string) => (isMine(key) ? openMine(key) : go(key as View));

  // "Getting started n of N": the steps this role has, and the one to do next.
  const steps = stepsFor(roleView);
  const done = steps.filter((step) => state.completed.includes(step)).length;
  const nextToDo = steps.find((step) => !state.completed.includes(step));

  // What every page header shares: search that opens the palette. The guide is the floating chat (decision 129).
  const chrome = useMemo(
    () => ({
      search: { label: t('shell.search.label'), shortcut: t('shell.search.shortcut'), onOpen: () => setPaletteOpen(true) },
    }),
    [t],
  );

  const Screen = SCREENS[view];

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
              // After the sign-off there is nothing left to get started on (decision 157).
              nextToDo === undefined || state.signedOff !== null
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
        // On the review the lineage sits beside the conversation, so it never covers the chatbox (decision 166).
        panelPlacement={view === 'decisions' ? 'docked' : 'side'}
        panelLabel={t('shell.panel.lineage')}
        panel={panel?.type === 'lineage' ? <LineagePanel target={panel.target} onClose={closePanel} /> : undefined}
        overlay={inReview ? undefined : <ChatOverlay open={state.guideOpen} onOpenChange={actions.setGuideOpen} />}
        overlayOpen={overlayOpen}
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
        groups={paletteViews.groups}
        onSelect={(item) => {
          if (paletteViews.onSelect(item)) setQuery('');
          setPaletteOpen(false);
        }}
        emptyText={t('shell.palette.empty')}
        hints={[
          { keys: '↑↓', label: t('shell.palette.hint.move') },
          { keys: '↵', label: t('shell.palette.hint.open') },
          { keys: 'Esc', label: t('shell.palette.hint.close') },
        ]}
      />
      {/* The onboarding over home, the first time someone who decides arrives (decision 146). */}
      {view === 'home' && permissions.canDecide && !state.onboarded && <Onboarding />}
    </>
  );
}
