import React from 'react';
import type { BadgeGroupProps } from './Badge.types';

const BadgeGroup: React.FC<BadgeGroupProps> = ({
  children,
  badge = 'leading',
  size = 'md',
  type = 'pill-color',
  color = 'gray',
  showIcon = true,
  className = '',
}) => {
  return (
    <span
      className={[
        'ds-badge-group',
        `ds-badge-group--${size}`,
        `ds-badge-group--${type}`,
        `ds-badge-group--${color}`,
        `ds-badge-group--${badge}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {badge === 'leading' && (
        <span className="ds-badge-group__badge">
          {showIcon && <span className="ds-badge-group__dot" />}
          <span className="ds-badge-group__badge-text">Label</span>
        </span>
      )}

      <span className="ds-badge-group__text">{children}</span>

      {badge === 'trailing' && (
        <span className="ds-badge-group__badge">
          {showIcon && <span className="ds-badge-group__dot" />}
          <span className="ds-badge-group__badge-text">Label</span>
        </span>
      )}
    </span>
  );
};

BadgeGroup.displayName = 'BadgeGroup';

export { BadgeGroup };
export default BadgeGroup;
