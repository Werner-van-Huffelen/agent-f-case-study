import { useProfile, useT } from '../../profile';
import { useAppData } from '../../app/AppData';
import { useApp } from '../../app/AppState';
import { useNavigator } from '../../app/Navigation';
import { ProfileNoticeAlert } from '../../app/ProfileNoticeAlert';
import { roleIdToWords } from '../../app/titles';
import './welcome.css';

/**
 * Step 0 (F1): "Welcome, {company}" and who are you? One card per role in the engine's users; picking
 * one stores the role, completes the step and goes on to the first step that role has left.
 */
export function WelcomeScreen() {
  const t = useT();
  const profile = useProfile();
  const { books, company } = useAppData();
  const { state, actions } = useApp();
  const { go } = useNavigator();

  // One card per role: the first person with it.
  const people = books.summary.customer.users.filter((user, index, all) => all.findIndex((other) => other.role === user.role) === index);

  const pick = (roleId: string) => {
    actions.selectRole(roleId);
    actions.completeStep(0);
    // Everyone lands on home; someone who decides gets the onboarding over it (decision 146).
    go('home');
  };

  return (
    <div className="ds-welcome">
      <div className="ds-welcome__surface">
        <ProfileNoticeAlert />
        <h1 className="ds-welcome__title">{t('welcome.title', { company })}</h1>
        <p className="ds-welcome__lead">{t('welcome.lead')}</p>
        <h2 className="ds-welcome__question" id="ds-welcome-question">
          {t('welcome.question')}
        </h2>
        <ul className="ds-welcome__roles" aria-labelledby="ds-welcome-question">
          {people.map((person) => {
            const definition = Object.prototype.hasOwnProperty.call(profile.roles, person.role) ? profile.roles[person.role] : undefined;
            const roleName = definition ? t(definition.nameKey) : roleIdToWords(person.role);
            // The person from the profile's team; the engine's users carry only the role, so it would repeat (decision 169).
            const personName = profile.team?.find((m) => m.role === person.role)?.name ?? (person.name !== roleName ? person.name : '');
            return (
              <li key={person.role} className="ds-welcome__item">
                <button
                  type="button"
                  className={['ds-welcome__role', state.role === person.role ? 'ds-welcome__role--current' : ''].filter(Boolean).join(' ')}
                  aria-current={state.role === person.role ? 'true' : undefined}
                  onClick={() => pick(person.role)}
                >
                  <span className="ds-welcome__role-name">{roleName}</span>
                  {personName && <span className="ds-welcome__role-person">{personName}</span>}
                  <span className="ds-welcome__role-description">{definition ? t(definition.descriptionKey) : t('welcome.role.restricted.description')}</span>
                  <span className="ds-welcome__role-action">{t('welcome.role.action', { role: roleName })}</span>
                </button>
              </li>
            );
          })}
        </ul>
        <p className="ds-welcome__note">{t('welcome.note')}</p>
      </div>
    </div>
  );
}
