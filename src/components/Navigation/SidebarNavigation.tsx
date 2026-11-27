import React from 'react';
import type { NavItem, SidebarNavigationProps } from './Navigation.types';
import { NavItemBase } from './NavItemBase';
import { NavDropdown } from './NavDropdown';
import { NavAccountCard } from './NavAccountCard';
import { NavFeaturedCard } from './NavFeaturedCard';
import { Tooltip } from '../Tooltip';
import { Icon } from '../Icons';

/** Splits the items into runs of the same section; items without one stay in runs of their own. */
function sectionsOf(items: NavItem[]): { section?: string; items: NavItem[] }[] {
  const blocks: { section?: string; items: NavItem[] }[] = [];
  for (const item of items) {
    const last = blocks[blocks.length - 1];
    if (last && last.section === item.section) last.items.push(item);
    else blocks.push({ section: item.section, items: [item] });
  }
  return blocks;
}

const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  style = 'simple',
  open = true,
  logo,
  items,
  secondaryItems,
  featuredCard,
  accountCard,
  footer,
  collapsed = false,
  onCollapsedChange,
  collapseLabel,
  collapseShortcut,
  searchPlaceholder,
  searchShortcut,
  onSearch,
  currentKey,
  onItemClick,
  className = '',
}) => {
  const isCurrent = (item: { key: string; children?: { key: string }[] }): boolean =>
    item.key === currentKey || !!item.children?.some((c) => c.key === currentKey);

  return (
    <aside
      className={[
        'ds-sidebar',
        `ds-sidebar--${style}`,
        open ? 'ds-sidebar--open' : 'ds-sidebar--closed',
        collapsed ? 'ds-sidebar--collapsed' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      aria-label="Sidebar navigation"
    >
      {/* Header */}
      <div className="ds-sidebar__header">
        {(logo || onCollapsedChange) && (
          <div className="ds-sidebar__top">
            {logo && <div className="ds-sidebar__logo">{logo}</div>}
            {onCollapsedChange && collapseLabel && (
              <Tooltip content={collapseShortcut ? `${collapseLabel} (${collapseShortcut})` : collapseLabel} placement={collapsed ? 'right' : 'bottom'}>
                <button
                  type="button"
                  className="ds-sidebar__collapse"
                  aria-label={collapseLabel}
                  aria-keyshortcuts={collapseShortcut ? 'Meta+\\ Control+\\' : undefined}
                  onClick={() => onCollapsedChange(!collapsed)}
                >
                  <Icon name={collapsed ? 'chevron-right-double' : 'chevron-left-double'} size={16} />
                </button>
              </Tooltip>
            )}
          </div>
        )}
        {onSearch && !collapsed && (
          <div className="ds-sidebar__search">
            <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round">
              <circle cx="9.17" cy="9.17" r="5.83" />
              <path d="M17.5 17.5l-3.63-3.63" />
            </svg>
            <input
              type="text"
              placeholder={searchPlaceholder || 'Search'}
              className="ds-sidebar__search-input"
              onChange={(e) => onSearch(e.target.value)}
            />
            {searchShortcut && (
              <span className="ds-sidebar__search-shortcut">{searchShortcut}</span>
            )}
          </div>
        )}
      </div>

      {/* Primary nav */}
      <nav className="ds-sidebar__nav">
        {collapsed ? (
          <div className="ds-sidebar__rail">
            {items.map((item) => (
              <NavItemBase key={item.key} item={item} collapsed current={isCurrent(item)} onClick={onItemClick} />
            ))}
          </div>
        ) : sectionsOf(items).map((block, index) => {
          const rows = block.items.map((item) => (
            <React.Fragment key={item.key}>
              {item.divider && <hr className="ds-sidebar__divider" aria-hidden="true" />}
              {item.children && item.children.length > 0 ? (
                <NavDropdown
                  item={item}
                  current={isCurrent(item)}
                  defaultOpen={isCurrent(item)}
                  onClick={onItemClick}
                />
              ) : (
                <NavItemBase
                  item={item}
                  current={item.key === currentKey}
                  onClick={onItemClick}
                />
              )}
            </React.Fragment>
          ));
          return block.section === undefined ? (
            <React.Fragment key={index}>{rows}</React.Fragment>
          ) : (
            <div key={index} className="ds-sidebar__section" role="group" aria-label={block.section}>
              <div className="ds-sidebar__section-heading" aria-hidden="true">
                {block.section}
              </div>
              {rows}
            </div>
          );
        })}
      </nav>

      {/* Spacer */}
      <div className="ds-sidebar__spacer" />

      {/* Secondary nav */}
      {secondaryItems && secondaryItems.length > 0 && (
        <nav className="ds-sidebar__secondary">
          {secondaryItems.map((item) => (
            <NavItemBase
              key={item.key}
              item={item}
              collapsed={collapsed}
              current={item.key === currentKey}
              onClick={onItemClick}
            />
          ))}
        </nav>
      )}

      {/* Featured card */}
      {featuredCard && !collapsed && <NavFeaturedCard {...featuredCard} />}

      {/* Account card */}
      {accountCard && !collapsed && <NavAccountCard {...accountCard} />}

      {/* Footer, pinned to the bottom */}
      {footer && <div className="ds-sidebar__footer">{footer}</div>}
    </aside>
  );
};

SidebarNavigation.displayName = 'SidebarNavigation';
export { SidebarNavigation };
