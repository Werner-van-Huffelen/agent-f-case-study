import type { ReactNode } from 'react';
import { Button, EmptyState } from '../components';
import { usePermissions, useApp } from './AppState';
import { useNavigator } from './Navigation';
import { ScreenHeader } from './ScreenHeader';
import { VIEW_TITLE_KEYS } from './titles';
import { hasString } from './titles';
import { nextStep, stepOfView, viewOfStep } from './views';
import type { View } from './views';
import { useProfile, useT } from '../profile';

/**
 * What a screen shows until its own is built: its title, "being built", and one button that completes
 * the step and moves on to the next one for this role, so the whole flow can be clicked through.
 * Screens replace it; `children` is for what a placeholder adds under the message.
 */
export function ViewPlaceholder({ view, children }: { view: View; children?: ReactNode }) {
  const t = useT();
  const profile = useProfile();
  const { actions } = useApp();
  const { go } = useNavigator();
  const permissions = usePermissions();
  const step = stepOfView(view);
  const next = nextStep(step, permissions.view);
  const title = t(VIEW_TITLE_KEYS[view]);

  const carryOn = () => {
    actions.completeStep(step);
    go(next === null ? 'home' : viewOfStep(next));
  };

  return (
    <>
    <ScreenHeader title={title} titleId={`ds-app-title-${view}`} subtitle={hasString(profile, `shell.subtitle.${view}`) ? t(`shell.subtitle.${view}`) : undefined} />
    <section className="ds-app__placeholder" aria-labelledby={`ds-app-title-${view}`}>
      <EmptyState
        title={t('shell.placeholder.title')}
        description={t(step < 0 ? 'shell.placeholder.descriptionPlain' : 'shell.placeholder.description', { view: title })}
        action={
          step < 0 ? undefined : (
            <Button hierarchy="cta" onClick={carryOn}>
              {next === null ? t('shell.placeholder.finish') : t('shell.placeholder.continue')}
            </Button>
          )
        }
      />
      {children}
    </section>
    </>
  );
}
