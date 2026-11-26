import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, Breadcrumb, Button, CommandPalette, Icon, SidebarNavigation, useCommandPaletteShortcut } from '../components';
import type { NavItem } from '../components';
import { useT } from '../profile';
import agentFLogo from './assets/agent-f-logo.png';
import { useAppData, useOpenCounts } from './AppData';
import { useApp, usePermissions } from './AppState';
import { useExtraBreadcrumbs } from './Breadcrumb';
import { useNavigator } from './Navigation';
import { NotAvailable } from './NotAvailable';
import { RoleSwitcher } from './RoleSwitcher';
import { ProfileNoticeAlert } from './ProfileNoticeAlert';
import { SCREENS } from './screens';
import { VIEW_TITLE_KEYS } from './titles';
import { canOpenView, stepOfView, stepsFor, viewOfStep } from './views';
import type { View } from './views';
import { GuidePanel } from '../screens/guide';
import { LineagePanel } from '../screens/lineage';

/** The views where the guide floats over the content instead of sitting beside it. */
const FLOATING_GUIDE_VIEWS: readonly View[] = ['home', 'welcome'];

/** The product frame around every screen but the welcome: sidebar, top bar, the screen and the right-hand panel. */
export function Shell() {
  const t = useT();
  const { company, groups } = useAppData();
  const { state, actions } = useApp();
  const permissions = usePermissions();
  const { view, groupId, panel, go, closePanel, toggleGuide } = useNavigator();
  const counts = useOpenCounts();
  const extraCrumbs = useExtraBreadcrumbs();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [query, setQuery] = useState('');
  useCommandPaletteShortcut(() => setPaletteOpen((open) => !open));

  const roleView = permissions.view;
  const viewTitle = t(VIEW_TITLE_KEYS[view]);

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
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    document.querySelector<HTMLElement>('main')?.focus();
  }, [view, groupId]);

  const doNow = useMemo(() => {
    let count = 0;
    for (const group of groups) for (const question of group.questions) if (question.label === 'doNow' && !(question.decisionId in state.decisions)) count += 1;
    return count;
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
  }, [t, roleView, permissions.canDecide, doNow, decidedCount, counts.total]);

  const currentKey = view;

  const onItemClick = (key: string) => go(key as View);

  // "Getting started n of N": the steps this role has, and the one to do next.
  const steps = stepsFor(roleView);
  const done = steps.filter((step) => state.completed.includes(step)).length;
  const nextToDo = steps.find((step) => !state.completed.includes(step));

  const breadcrumb = (
    <Breadcrumb
      ariaLabel={t('shell.breadcrumb.label')}
      items={[
        { key: 'view', label: viewTitle, onClick: () => go(view, { groupId }) },
        ...extraCrumbs,
      ]}
    />
  );

  const Screen = SCREENS[view];
  const guideShown = panel?.type === 'guide';
  // Where the panel sits, per view (decision #75): the guide floats over the content on the home and the
  // welcome, and sits beside it everywhere else. The lineage always sits beside it.
  const panelPlacement = guideShown && FLOATING_GUIDE_VIEWS.includes(view) ? 'floating' : 'side';

  return (
    <>
      <AppShell
        sidebarLandmark={false}
        sidebarLabel={t('shell.sidebar.label')}
        sidebar={
          <SidebarNavigation
            logo={
              <span className="ds-app__brand">
                <img className="ds-app__brand-logo" src={agentFLogo} alt={t('shell.brand.logoAlt')} />
                <span className="ds-app__brand-company">{company}</span>
              </span>
            }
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
                <RoleSwitcher />
              </div>
            }
          />
        }
        headerLabel={t('shell.header.label')}
        breadcrumb={breadcrumb}
        search={{ label: t('shell.search.label'), shortcut: t('shell.search.shortcut'), onOpen: () => setPaletteOpen(true) }}
        actions={
          <Button
            hierarchy="secondary"
            size="sm"
            aria-pressed={guideShown}
            iconLeading={<Icon name="message-question-circle" size={16} />}
            onClick={toggleGuide}
          >
            {guideShown ? t('shell.guide.close') : t('shell.guide.open')}
          </Button>
        }
        skipLabel={t('shell.skip')}
        panelPlacement={panelPlacement}
        panelLabel={panel?.type === 'lineage' ? t('shell.panel.lineage') : t('shell.panel.guide')}
        panel={
          panel?.type === 'lineage' ? <LineagePanel target={panel.target} onClose={closePanel} /> : panel?.type === 'guide' ? <GuidePanel onClose={closePanel} /> : undefined
        }
      >
        <div className="ds-app__view">
          <ProfileNoticeAlert />
          {canOpenView(roleView, view) ? <Screen /> : <NotAvailable />}
        </div>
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
