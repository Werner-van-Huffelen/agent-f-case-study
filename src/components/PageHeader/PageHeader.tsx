import { Button } from '../Button';
import { Icon } from '../Icons';
import type { PageHeaderProps } from './PageHeader.types';

/**
 * The top of a page inside the content card: an optional back link, the title with one muted line, and on
 * the right the search field, the guide and the page's own actions. A hairline separates it from the
 * content. Fills the width of the card. A plain div, not a header element: it must not become a second
 * banner landmark; the page has none.
 */
const PageHeader = ({ title, titleId, subtitle, back, meta, search, guide, actions, tabs, toolsStart, className = '' }: PageHeaderProps) => (
  <div className={['ds-page-header', tabs ? 'ds-page-header--tabs' : '', className].filter(Boolean).join(' ')}>
    {back && (
      <div className="ds-page-header__back">
        <Button hierarchy="link-gray" size="sm" iconLeading={<Icon name="arrow-left" size={16} />} onClick={back.onClick}>
          {back.label}
        </Button>
      </div>
    )}
    <div className="ds-page-header__row">
      <div className="ds-page-header__text">
        <div className="ds-page-header__heading">
          <h1 id={titleId} className="ds-page-header__title">
            {title}
          </h1>
          {meta && <div className="ds-page-header__meta">{meta}</div>}
        </div>
        {subtitle && <p className="ds-page-header__subtitle">{subtitle}</p>}
      </div>
      {tabs && <div className="ds-page-header__tabs">{tabs}</div>}
      {(search || guide || actions || toolsStart) && (
        <div className="ds-page-header__tools">
          {toolsStart}
          {search && (
            <button type="button" className="ds-page-header__search" onClick={search.onOpen}>
              <Icon name="search-lg" size={16} />
              <span className="ds-page-header__search-label">{search.label}</span>
              {search.shortcut && <kbd className="ds-page-header__search-shortcut">{search.shortcut}</kbd>}
            </button>
          )}
          {guide && (
            <Button hierarchy="secondary" size="sm" aria-pressed={guide.pressed} iconLeading={<Icon name="message-question-circle" size={16} />} onClick={guide.onToggle}>
              {guide.label}
            </Button>
          )}
          {actions}
        </div>
      )}
    </div>
  </div>
);

PageHeader.displayName = 'PageHeader';

export { PageHeader };
export default PageHeader;
