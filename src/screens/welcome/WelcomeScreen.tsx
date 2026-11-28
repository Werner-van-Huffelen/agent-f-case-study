import { useState } from 'react';
import type { FormEvent } from 'react';
import { useProfile, useT } from '../../profile';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ProfileNoticeAlert } from '../../app/ProfileNoticeAlert';
import agentFLogoMark from '../../app/assets/agent-f-mark.png';
import { Button, Icon, InputField } from '../../components';
import '../onboarding/onboarding.css';
import './welcome.css';

/**
 * Step 0 (F1, decision 182): sign in. It looks like the onboarding that follows (the same split frame): on the
 * left the logo and the company, "Sign in", e-mail and password, one coral button; on the right the pitch on
 * the warm glow. It's a demo, so any e-mail and password work: the address of someone in the profile's team
 * signs in as them, any other as the first of the team (the finance lead). Nothing is checked or kept, the
 * password least of all. Another role is a click away in the sidebar's role switcher.
 */
export function WelcomeScreen() {
  const t = useT();
  const profile = useProfile();
  const { books, company } = useAppData();
  const { actions } = useApp();
  const { go } = useNavigator();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);

  const emailMissing = email.trim() === '';
  const passwordMissing = password === '';

  const roleFor = (address: string): string => {
    const known = profile.team?.find((member) => member.email.toLocaleLowerCase() === address.trim().toLocaleLowerCase());
    return known?.role ?? profile.team?.[0]?.role ?? books.summary.customer.users[0].role;
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setTried(true);
    if (emailMissing || passwordMissing) return;
    actions.selectRole(roleFor(email));
    actions.completeStep(0);
    // Everyone lands on home; someone who decides gets the onboarding over it (decision 146).
    go('home');
  };

  return (
    <main className="ds-ob ds-signin">
      <div className="ds-ob__frame">
        <section className="ds-ob__left">
          <span className="ds-ob__brand">
            <img className="ds-ob__mark" src={agentFLogoMark} alt="" />
            <span className="ds-ob__strong">{company}</span>
          </span>

          <form className="ds-ob__form" onSubmit={submit} noValidate>
            <ProfileNoticeAlert />
            <h1 className="ds-ob__title">{t('signin.title')}</h1>
            <p className="ds-ob__lead">{t('signin.lead', { company })}</p>
            <div className="ds-ob__body">
              <InputField
                label={t('signin.email')}
                htmlType="email"
                autoComplete="username"
                placeholder={t('signin.email.placeholder')}
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                destructive={tried && emailMissing}
                errorMessage={t('signin.email.missing')}
              />
              <InputField
                label={t('signin.password')}
                htmlType="password"
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                destructive={tried && passwordMissing}
                errorMessage={t('signin.password.missing')}
              />
              <Button hierarchy="cta" type="submit" className="ds-ob__primary">{t('signin.submit')}</Button>
              <p className="ds-signin__demo ds-ob__muted">
                <Icon name="info-circle" size={14} /> {t('signin.demo')}
              </p>
            </div>
          </form>

          <p className="ds-ob__privacy ds-ob__muted">
            <Icon name="lock-01" size={14} /> {t('onboarding.privacy')}
          </p>
        </section>

        <aside className="ds-ob__right ds-signin__right" aria-hidden="true">
          <p className="ds-signin__pitch">{t('onboarding.preview.pitch')}</p>
          {/* A quiet picture of the product, no data before signing in: the books balancing, and a question in the conversation. */}
          <div className="ds-signin__scene">
            <div className="ds-signin__card">
              <div className="ds-signin__card-head">
                <img className="ds-signin__card-mark" src={agentFLogoMark} alt="" />
                <span className="ds-signin__line ds-signin__line--strong" />
              </div>
              {[0, 1, 2].map((row) => (
                <div key={row} className="ds-signin__row">
                  <span className="ds-signin__line" />
                  <span className="ds-signin__line ds-signin__line--short" />
                  <span className="ds-signin__tick"><Icon name="check" size={12} /></span>
                </div>
              ))}
              <div className="ds-signin__bars">
                <span className="ds-signin__bar" />
                <span className="ds-signin__bar" />
              </div>
            </div>
            <div className="ds-signin__bubble">
              <span className="ds-signin__line ds-signin__line--light" />
              <span className="ds-signin__line ds-signin__line--light ds-signin__line--short" />
              <span className="ds-signin__chips">
                <span className="ds-signin__chip ds-signin__chip--on" />
                <span className="ds-signin__chip" />
              </span>
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
