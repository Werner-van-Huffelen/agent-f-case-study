import { useEffect, useId, useRef, useState } from 'react';
import { Avatar, Icon, Tooltip } from '../components';
import { getPermissions, useProfile, useT } from '../profile';
import { useAppData } from './AppData';
import { useApp } from './AppState';
import { useNavigator } from './Navigation';
import { initialsOf, roleIdToWords } from './titles';
import { canOpenView, resumeView } from './views';

/**
 * The current role at the bottom of the sidebar. Clicking it opens an overlay listing every role in the
 * engine's users; picking one switches role and keeps the onboarding progress. If the new role can't see
 * the current view, it goes to where that role picks up.
 */
export function RoleSwitcher({ collapsed = false }: { /** Only the avatar, for the collapsed sidebar. */ collapsed?: boolean }) {
  const t = useT();
  const profile = useProfile();
  const { books } = useAppData();
  const { state, actions } = useApp();
  const { view, go } = useNavigator();
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const nameOf = (roleId: string) => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
    return definition ? t(definition.nameKey) : roleIdToWords(roleId);
  };
  const descriptionOf = (roleId: string) => {
    const definition = Object.prototype.hasOwnProperty.call(profile.roles, roleId) ? profile.roles[roleId] : undefined;
    return definition ? t(definition.descriptionKey) : t('welcome.role.restricted.description');
  };
  const roles = books.summary.customer.users
    .map((user) => user.role)
    .filter((role, index, all) => all.indexOf(role) === index);
  const current = state.role ?? '';

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"], [role="menuitemradio"]')?.focus();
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

  const pick = (roleId: string) => {
    setOpen(false);
    buttonRef.current?.focus();
    if (roleId === current) return;
    actions.selectRole(roleId);
    const roleView = getPermissions(profile, roleId).view;
    if (!canOpenView(roleView, view)) go(resumeView(state.completed, roleView));
  };

  const switchLabel = t('shell.role.switchLabel', { role: nameOf(current) });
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
        <Avatar size="sm" initials={initialsOf(nameOf(current))} />
        {!collapsed && (
          <>
            <span className="ds-app__role-button-text">
              <span className="ds-app__who-name">{nameOf(current)}</span>
              <span className="ds-app__role-hint">{t('shell.role.hint')}</span>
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
        <div ref={menuRef} id={menuId} className="ds-app__role-menu" role="menu" aria-label={t('shell.role.menuTitle')}>
          <p className="ds-app__role-menu-title">{t('shell.role.menuTitle')}</p>
          {roles.map((roleId) => (
            <button
              key={roleId}
              type="button"
              role="menuitemradio"
              aria-checked={roleId === current}
              className="ds-app__role-option"
              onClick={() => pick(roleId)}
            >
              <Avatar size="sm" initials={initialsOf(nameOf(roleId))} />
              <span className="ds-app__role-option-text">
                <span className="ds-app__role-option-name">{nameOf(roleId)}</span>
                <span className="ds-app__role-option-description">{descriptionOf(roleId)}</span>
              </span>
              {roleId === current && <Icon name="check" size={16} />}
            </button>
          ))}
          <hr className="ds-app__role-divider" />
          <button type="button" role="menuitem" className="ds-app__role-option ds-app__role-option--action" onClick={restart}>
            {t('shell.restart')}
          </button>
        </div>
      )}
    </div>
  );
}
