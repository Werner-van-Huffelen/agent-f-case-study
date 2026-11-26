import React from 'react';
import type { ChangeIndicatorProps } from './Metric.types';

const ChangeIndicator: React.FC<ChangeIndicatorProps> = ({
  type = '01',
  trend = 'positive',
  value,
  icon,
  className = '',
}) => {
  const isPositive = trend === 'positive';

  const defaultIcon = (
    <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
      {isPositive ? (
        <path d="M5.83 14.17L14.17 5.83M14.17 5.83H6.67M14.17 5.83v7.5" />
      ) : (
        <path d="M14.17 5.83L5.83 14.17M5.83 14.17h7.5M5.83 14.17v-7.5" />
      )}
    </svg>
  );

  const renderedIcon = icon ?? defaultIcon;

  if (type === '03') {
    return (
      <span
        className={[
          'ds-change',
          'ds-change--badge',
          `ds-change--${trend}`,
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {renderedIcon}
        <span className="ds-change__value">{value}</span>
      </span>
    );
  }

  return (
    <span
      className={[
        'ds-change',
        `ds-change--${type}`,
        `ds-change--${trend}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {type === '02' && renderedIcon}
      <span className="ds-change__value">{value}</span>
      {type === '01' && renderedIcon}
    </span>
  );
};

ChangeIndicator.displayName = 'ChangeIndicator';
export { ChangeIndicator };
