import { useEffect, useMemo, useRef, useState } from 'react';
import { AppShell, Avatar, Breadcrumb, Button, CommandPalette, Icon, SidebarNavigation, useCommandPaletteShortcut } from '../components';
import type { NavItem } from '../components';
import { useProfile, useT } from '../profile';
import agentFLogo from './assets/agent-f-logo.png';
import { useAppData, useOpenCounts } from './AppData';
import { useApp, usePermissions } from './AppState';
import { useExtraBreadcrumbs } from './Breadcrumb';
import { useNavigator } from './Navigation';
import { NotAvailable } from './NotAvailable';
import { ProfileNoticeAlert } from './ProfileNoticeAlert';
import { SCREENS } from './screens';
import { VIEW_TITLE_KEYS, hasString, initialsOf, roleIdToWords } from './titles';
import { canOpenView, stepOfView, stepsFor, viewOfStep } from './views';
import type { View } from './views';
import { GuidePanel } from '../screens/guide';
import { LineagePanel } from '../screens/lineage';

/** The product frame around every screen but the welcome: sidebar, top bar, the screen and the right-hand panel. */
export function Shell() {
  const t = useT();
  const profile = useProfile();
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
  const definition = state.role !== null && Object.prototype.hasOwnProperty.call(profile.roles, state.role) ? profile.roles[state.role] : undefined;
  const roleName = definition ? t(definition.nameKey) : roleIdToWords(state.role ?? '');
  const viewTitle = t(VIEW_TITLE_KEYS[view]);

  // Being on a screen means having reached its step.
  const { reachStep } = actions;
  useEffect(() => {
    reachStep(stepOfView(view));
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

  const tierLabel = (tier: string) => (hasString(profile, `shell.tier.${tier}`) ? t(`shell.tier.${tier}`) : roleIdToWords(tier));

  const items = useMemo<NavItem[]>(() => {
    const list: NavItem[] = [{ key: 'home', label: t('sidebar.section.home'), icon: <Icon name="home-01" size={20} /> }];
    if (canOpenView(roleView, 'decisions')) {
      list.push({
        key: 'decisions',
        label: t('sidebar.section.decisions'),
        icon: <Icon name="check-done-01" size={20} />,
        badge: counts.total,
        children: [
          { key: 'decisions:all', label: t('shell.nav.decisions.all'), badge: counts.total },
          ...counts.byTier.map(({ tier, count }) => ({ key: `decisions:tier:${tier}`, label: tierLabel(tier), badge: count })),
        ],
      });
    }
    if (counts.findings > 0) list.push({ key: 'found', label: t('sidebar.section.found'), icon: <Icon name="flag-01" size={20} />, badge: counts.findings });
    if (canOpenView(roleView, 'books')) list.push({ key: 'books', label: t('shell.nav.books'), icon: <Icon name="book-open-01" size={20} /> });
    if (canOpenView(roleView, 'handover')) list.push({ key: 'handover', label: t('shell.nav.handover'), icon: <Icon name="file-check-02" size={20} /> });
    return list;
    // tierLabel only reads the profile and t, which t's and profile's identity cover.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t, profile, roleView, counts]);

  const currentKey = (() => {
    if (view === 'home') return 'home';
    if (view === 'decisions') {
      const tier = groups.find((group) => group.id === groupId)?.tier;
      return tier ? `decisions:tier:${tier}` : 'decisions:all';
    }
    return view;
  })();

  const onItemClick = (key: string) => {
    if (key === 'found') go('home');
    else if (key === 'decisions:all') go('decisions');
    else if (key.startsWith('decisions:tier:')) {
      const tier = counts.byTier.find((entry) => `decisions:tier:${entry.tier}` === key);
      go('decisions', { groupId: tier?.firstGroupId });
    } else go(key as View);
  };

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

  const restart = () => {
    actions.reset();
    go('welcome');
  };

  const Screen = SCREENS[view];
  const guideShown = panel?.type === 'guide';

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
                <span className="ds-app__who">
                  <Avatar size="sm" initials={initialsOf(roleName)} />
                  <span className="ds-app__who-name">{roleName}</span>
                </span>
                <div className="ds-app__sidebar-links">
                  <Button hierarchy="link-gray" size="sm" onClick={() => go('welcome')}>
                    {t('shell.switchRole')}
                  </Button>
                  <Button hierarchy="link-gray" size="sm" onClick={restart}>
                    {t('shell.restart')}
                  </Button>
                </div>
              </div>
            }
          />
        }
        headerLabel={t('shell.header.label')}
        breadcrumb={breadcrumb}
        search={{ label: t('shell.search.label'), shortcut: t('shell.search.shortcut'), onOpen: () => setPaletteOpen(true) }}
        actions={
          <Button
            hierarchy="primary"
            size="sm"
            aria-pressed={guideShown}
            iconLeading={<Icon name="message-question-circle" size={16} />}
            onClick={toggleGuide}
          >
            {guideShown ? t('shell.guide.close') : t('shell.guide.open')}
          </Button>
        }
        skipLabel={t('shell.skip')}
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
