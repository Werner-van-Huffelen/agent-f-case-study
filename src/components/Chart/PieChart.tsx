import React from 'react';
import type { PieChartProps } from './Chart.types';
import { ChartLegend } from './ChartLegend';

const SIZE_MAP = { xxs: 80, xs: 120, sm: 160, md: 240, lg: 320 };
const HOLE_MAP = { none: 0, '25%': 0.25, '50%': 0.5, '75%': 0.75 };

const CHART_COLORS = [
  'rgb(126, 86, 216)',
  'rgb(157, 118, 237)',
  'rgb(182, 146, 246)',
  'rgb(214, 187, 251)',
  'rgb(233, 215, 254)',
  'rgb(216, 216, 216)',
];

const PieChart: React.FC<PieChartProps> = ({
  slices,
  size = 'md',
  hole = 'none',
  showLegend = false,
  className = '',
}) => {
  const diameter = SIZE_MAP[size];
  const radius = diameter / 2;
  const holeFraction = HOLE_MAP[hole];
  const innerRadius = radius * holeFraction;

  const total = slices.reduce((sum, s) => sum + (parseFloat(String(s.value)) || 0), 0) || 1;

  let cumulativeAngle = -90;
  const paths = slices.map((slice, i) => {
    const value = parseFloat(String(slice.value)) || 0;
    const angle = (value / total) * 360;
    const startAngle = cumulativeAngle;
    const endAngle = cumulativeAngle + angle;
    cumulativeAngle = endAngle;

    const startRad = (startAngle * Math.PI) / 180;
    const endRad = (endAngle * Math.PI) / 180;
    const largeArc = angle > 180 ? 1 : 0;

    const outerX1 = radius + radius * Math.cos(startRad);
    const outerY1 = radius + radius * Math.sin(startRad);
    const outerX2 = radius + radius * Math.cos(endRad);
    const outerY2 = radius + radius * Math.sin(endRad);

    let d: string;
    if (innerRadius > 0) {
      const innerX1 = radius + innerRadius * Math.cos(startRad);
      const innerY1 = radius + innerRadius * Math.sin(startRad);
      const innerX2 = radius + innerRadius * Math.cos(endRad);
      const innerY2 = radius + innerRadius * Math.sin(endRad);
      d = `M ${outerX1} ${outerY1} A ${radius} ${radius} 0 ${largeArc} 1 ${outerX2} ${outerY2} L ${innerX2} ${innerY2} A ${innerRadius} ${innerRadius} 0 ${largeArc} 0 ${innerX1} ${innerY1} Z`;
    } else {
      d = `M ${radius} ${radius} L ${outerX1} ${outerY1} A ${radius} ${radius} 0 ${largeArc} 1 ${outerX2} ${outerY2} Z`;
    }

    return (
      <path
        key={i}
        d={d}
        fill={slice.color || CHART_COLORS[i % CHART_COLORS.length]}
      />
    );
  });

  return (
    <div className={`ds-pie-chart ds-pie-chart--${size} ${className}`.trim()}>
      <svg
        className="ds-pie-chart__svg"
        viewBox={`0 0 ${diameter} ${diameter}`}
        width={diameter}
        height={diameter}
      >
        {paths}
      </svg>

      {showLegend && (
        <ChartLegend
          items={slices.map((s, i) => ({
            label: s.label,
            color: s.color || CHART_COLORS[i % CHART_COLORS.length],
            value: s.value,
          }))}
          orientation="vertical"
        />
      )}
    </div>
  );
};

PieChart.displayName = 'PieChart';
export { PieChart };
