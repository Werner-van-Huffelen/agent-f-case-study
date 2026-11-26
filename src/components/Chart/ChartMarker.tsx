import React from 'react';
import type { ChartMarkerProps } from './Chart.types';

const ChartMarker: React.FC<ChartMarkerProps> = ({
  type = 'line',
  x,
  height,
  className = '',
}) => {
  return (
    <div
      className={[
        'ds-chart-marker',
        `ds-chart-marker--${type}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={{ left: x, height }}
    >
      <div className="ds-chart-marker__line" />
      <div className="ds-chart-marker__dot" />
    </div>
  );
};

ChartMarker.displayName = 'ChartMarker';
export { ChartMarker };
