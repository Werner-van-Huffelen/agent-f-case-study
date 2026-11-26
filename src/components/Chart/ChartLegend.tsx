import React from 'react';
import type { ChartLegendProps } from './Chart.types';

const ChartLegend: React.FC<ChartLegendProps> = ({
  items,
  orientation = 'horizontal',
  className = '',
}) => {
  return (
    <div
      className={[
        'ds-chart-legend',
        `ds-chart-legend--${orientation}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {items.map((item, i) => (
        <div key={i} className="ds-chart-legend__item">
          <span
            className="ds-chart-legend__dot"
            style={{ backgroundColor: item.color }}
          />
          <span className="ds-chart-legend__label">{item.label}</span>
          {item.value !== undefined && (
            <span className="ds-chart-legend__value">{item.value}</span>
          )}
        </div>
      ))}
    </div>
  );
};

ChartLegend.displayName = 'ChartLegend';
export { ChartLegend };
