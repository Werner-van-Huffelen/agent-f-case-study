import type { EmptyStateProps } from './EmptyState.types';

const EmptyState = ({ title, description, icon, action, className = '' }: EmptyStateProps) => (
  <div className={['ds-empty-state', className].filter(Boolean).join(' ')}>
    {icon && <div className="ds-empty-state__icon">{icon}</div>}
    <h3 className="ds-empty-state__title">{title}</h3>
    {description && <p className="ds-empty-state__description">{description}</p>}
    {action && <div className="ds-empty-state__action">{action}</div>}
  </div>
);

EmptyState.displayName = 'EmptyState';

export { EmptyState };
export default EmptyState;
