import { useEffect, useId, useRef, useState } from 'react';
import { Avatar, Icon, Tooltip } from '../components';
import { useProfile, useT } from '../profile';
import { useApp } from './AppState';
import { useNavigator } from './Navigation';
import { initialsOf, roleIdToWords } from './titles';
import { useCompanyDetails } from '../screens/company/CompanyDetails';

/**
 * The person signed in, at the bottom of the sidebar (decision 221): their name and role, with their initials.
 * Clicking opens their menu: who they are, Settings, Sign out (back to the sign-in, where another person of the
 * team can sign in) and Start again. Roles are no longer switched from here; a person is their role.
 */
export function RoleSwitcher({ collapsed = false }: { /** Only the avatar, for the collapsed sidebar. */ collapsed?: boolean }) {
  const t = useT();
  const profile = useProfile();

  const { state, actions } = useApp();
  const { go } = useNavigator();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const nameOf = (roleId: string) => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
    return definition ? t(definition.nameKey) : roleIdToWords(roleId);
  };
  const current = state.role ?? '';
  // The person in this role: the company details as saved, else the profile's team.
  const people = useCompanyDetails().people;
  const person = people[current] ?? profile.team?.find((m) => m.role === current);
  const name = person?.name || nameOf(current);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        setOpen(false);
        buttonRef.current?.focus();
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"], [role="menuitem"]') ?? [])];
        const index = items.indexOf(document.activeElement as HTMLButtonElement);
        const next = event.key === 'ArrowDown' ? (index + 1) % items.length : (index - 1 + items.length) % items.length;
        items[next]?.focus();
        event.preventDefault();
      }
    };
    const onPointer = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !buttonRef.current?.contains(target)) setOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onPointer);
    };
  }, [open]);

  const restart = () => {
    setOpen(false);
    actions.reset();
    go('welcome');
  };

  const signOut = () => {
    setOpen(false);
    actions.signOut();
    go('welcome');
  };
  const settings = () => {
    setOpen(false);
    go('settings');
  };

  const switchLabel = t('shell.profile.label', { name });
  const trigger = (
      <button
        ref={buttonRef}
        type="button"
        className="ds-app__role-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={switchLabel}
        onClick={() => setOpen((value) => !value)}
      >
        <Avatar size="sm" initials={initialsOf(name)} />
        {!collapsed && (
          <>
            <span className="ds-app__role-button-text">
              <span className="ds-app__who-name">{name}</span>
              <span className="ds-app__role-hint">{nameOf(current)}</span>
            </span>
            <Icon name="chevron-selector-vertical" size={16} />
          </>
        )}
      </button>
  );

  return (
    <div className={collapsed ? 'ds-app__role ds-app__role--collapsed' : 'ds-app__role'}>
      {collapsed ? <Tooltip content={switchLabel} placement="right">{trigger}</Tooltip> : trigger}
      {open && (
        <div ref={menuRef} id={menuId} className="ds-app__role-menu" role="menu" aria-label={t('shell.profile.menu')}>
          <div className="ds-app__profile">
            <Avatar size="sm" initials={initialsOf(name)} />
            <span className="ds-app__role-option-text">
              <span className="ds-app__role-option-name">{name}</span>
              <span className="ds-app__role-option-description">{nameOf(current)}</span>
              {person?.email && <span className="ds-app__role-option-description">{person.email}</span>}
            </span>
          </div>
          <hr className="ds-app__role-divider" />
          <button type="button" role="menuitem" className="ds-app__role-option ds-app__role-option--action" onClick={settings}>
            <Icon name="settings-01" size={16} /> {t('settings.title')}
          </button>
          <button type="button" role="menuitem" className="ds-app__role-option ds-app__role-option--action" onClick={signOut}>
            <Icon name="log-out-01" size={16} /> {t('shell.profile.signOut')}
          </button>
          <hr className="ds-app__role-divider" />
          <button type="button" role="menuitem" className="ds-app__role-option ds-app__role-option--action" onClick={restart}>
            <Icon name="refresh-cw-01" size={16} /> {t('shell.restart')}
          </button>
        </div>
      )}
    </div>
  );
}
