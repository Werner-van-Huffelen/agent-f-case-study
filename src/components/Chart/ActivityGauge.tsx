import React from 'react';
import type { ActivityGaugeProps } from './Chart.types';
import { ChartLegend } from './ChartLegend';

const SIZE_MAP = { xs: 120, sm: 160, md: 240, lg: 320 };
const RING_WIDTHS = { xs: 10, sm: 12, md: 16, lg: 20 };
const RING_GAPS = { xs: 6, sm: 8, md: 12, lg: 16 };

const ActivityGauge: React.FC<ActivityGaugeProps> = ({
  size = 'md',
  rings,
  centerValue,
  centerLabel,
  legend = 'none',
  className = '',
}) => {
  const diameter = SIZE_MAP[size];
  const center = diameter / 2;
  const strokeWidth = RING_WIDTHS[size];
  const ringGap = RING_GAPS[size];

  const legendItems = rings.map((r) => ({
    label: r.label,
    color: r.color,
    value: `${Math.round((r.value / r.max) * 100)}%`,
  }));

  return (
    <div className={`ds-gauge ds-gauge--${size} ${className}`.trim()}>
      <div className="ds-gauge__chart">
        <svg viewBox={`0 0 ${diameter} ${diameter}`} width={diameter} height={diameter}>
          {rings.map((ring, i) => {
            const radius = center - strokeWidth / 2 - i * (strokeWidth + ringGap);
            if (radius <= 0) return null;
            const circumference = 2 * Math.PI * radius;
            const fraction = Math.min(ring.value / ring.max, 1);
            const dashOffset = circumference * (1 - fraction);

            return (
              <React.Fragment key={i}>
                {/* Background track */}
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke="rgb(238, 238, 236)"
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                />
                {/* Value arc */}
                <circle
                  cx={center}
                  cy={center}
                  r={radius}
                  fill="none"
                  stroke={ring.color}
                  strokeWidth={strokeWidth}
                  strokeLinecap="round"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  transform={`rotate(-90 ${center} ${center})`}
                />
              </React.Fragment>
            );
          })}
        </svg>

        {(centerValue || centerLabel) && (
          <div className="ds-gauge__center">
            {centerValue && <span className="ds-gauge__value">{centerValue}</span>}
            {centerLabel && <span className="ds-gauge__label">{centerLabel}</span>}
          </div>
        )}
      </div>

      {legend !== 'none' && (
        <ChartLegend
          items={legendItems}
          orientation={legend === 'right' ? 'vertical' : 'horizontal'}
        />
      )}
    </div>
  );
};

ActivityGauge.displayName = 'ActivityGauge';
export { ActivityGauge };
