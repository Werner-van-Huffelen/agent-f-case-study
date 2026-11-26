import React from 'react';
import type { RadarChartProps } from './Chart.types';
import { ChartLegend } from './ChartLegend';

const CHART_COLORS = [
  'rgba(126, 86, 216, 0.25)',
  'rgba(157, 118, 237, 0.25)',
];
const STROKE_COLORS = [
  'rgb(126, 86, 216)',
  'rgb(157, 118, 237)',
];

const RadarChart: React.FC<RadarChartProps> = ({
  axes,
  series,
  legend = 'none',
  className = '',
}) => {
  const size = 392;
  const center = size / 2;
  const maxRadius = 160;
  const levels = 5;

  const angleStep = (2 * Math.PI) / axes.length;
  const startAngle = -Math.PI / 2;

  const getPoint = (axisIndex: number, value: number, max: number) => {
    const angle = startAngle + axisIndex * angleStep;
    const r = (value / max) * maxRadius;
    return { x: center + r * Math.cos(angle), y: center + r * Math.sin(angle) };
  };

  const allMax = Math.max(...series.flatMap((s) => s.data), 1);

  const gridPolygons = Array.from({ length: levels }, (_, level) => {
    const r = ((level + 1) / levels) * maxRadius;
    const points = axes
      .map((_, i) => {
        const angle = startAngle + i * angleStep;
        return `${center + r * Math.cos(angle)},${center + r * Math.sin(angle)}`;
      })
      .join(' ');
    return points;
  });

  const legendItems = series.map((s, i) => ({
    label: s.name,
    color: STROKE_COLORS[i % STROKE_COLORS.length],
  }));

  return (
    <div className={`ds-radar-chart ${className}`.trim()}>
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="ds-radar-chart__svg">
        {/* Grid */}
        {gridPolygons.map((points, i) => (
          <polygon
            key={`grid-${i}`}
            points={points}
            fill="none"
            stroke="rgb(216, 216, 216)"
            strokeWidth="1"
          />
        ))}

        {/* Axis lines */}
        {axes.map((_, i) => {
          const angle = startAngle + i * angleStep;
          const x2 = center + maxRadius * Math.cos(angle);
          const y2 = center + maxRadius * Math.sin(angle);
          return (
            <line
              key={`axis-${i}`}
              x1={center}
              y1={center}
              x2={x2}
              y2={y2}
              stroke="rgb(216, 216, 216)"
              strokeWidth="1"
            />
          );
        })}

        {/* Data polygons */}
        {series.map((s, si) => {
          const points = s.data
            .map((v, i) => {
              const pt = getPoint(i, v, allMax);
              return `${pt.x},${pt.y}`;
            })
            .join(' ');
          return (
            <polygon
              key={`series-${si}`}
              points={points}
              fill={s.color ? `${s.color}40` : CHART_COLORS[si % CHART_COLORS.length]}
              stroke={s.color || STROKE_COLORS[si % STROKE_COLORS.length]}
              strokeWidth="2"
            />
          );
        })}

        {/* Axis labels */}
        {axes.map((label, i) => {
          const angle = startAngle + i * angleStep;
          const labelR = maxRadius + 24;
          const x = center + labelR * Math.cos(angle);
          const y = center + labelR * Math.sin(angle);
          return (
            <text
              key={`label-${i}`}
              x={x}
              y={y}
              className="ds-radar-chart__axis-label"
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {label}
            </text>
          );
        })}
      </svg>

      {legend !== 'none' && (
        <ChartLegend
          items={legendItems}
          orientation={legend === 'right' ? 'vertical' : 'horizontal'}
        />
      )}
    </div>
  );
};

RadarChart.displayName = 'RadarChart';
export { RadarChart };
