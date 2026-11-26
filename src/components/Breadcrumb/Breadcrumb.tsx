import { Icon } from '../Icons';
import type { BreadcrumbProps } from './Breadcrumb.types';

const Breadcrumb = ({ items, ariaLabel, className = '' }: BreadcrumbProps) => (
  <nav aria-label={ariaLabel} className={['ds-breadcrumb', className].filter(Boolean).join(' ')}>
    <ol className="ds-breadcrumb__list">
      {items.map((item, i) => {
        const isLast = i === items.length - 1;
        return (
          <li key={item.key} className="ds-breadcrumb__item">
            {isLast ? (
              <span className="ds-breadcrumb__current" aria-current="page">
                {item.label}
              </span>
            ) : (
              <button type="button" className="ds-breadcrumb__step" onClick={item.onClick}>
                {item.label}
              </button>
            )}
            {!isLast && <Icon name="chevron-right" size={16} className="ds-breadcrumb__separator" />}
          </li>
        );
      })}
    </ol>
  </nav>
);

Breadcrumb.displayName = 'Breadcrumb';

export { Breadcrumb };
export default Breadcrumb;
