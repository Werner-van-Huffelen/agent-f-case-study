import React from 'react';
import type { LineBarChartProps } from './Chart.types';
import { ChartLegend } from './ChartLegend';

const CHART_COLORS = [
  'rgb(126, 86, 216)',
  'rgb(157, 118, 237)',
  'rgb(182, 146, 246)',
  'rgb(214, 187, 251)',
  'rgb(233, 215, 254)',
  'rgb(216, 216, 216)',
];

const LineBarChart: React.FC<LineBarChartProps> = ({
  chartStyle = 'line',
  series,
  xLabels = [],
  yLabels = [],
  showAxisLabels = true,
  legend = 'none',
  width = 1216,
  height = 240,
  className = '',
}) => {
  const allValues = series.flatMap((s) => s.data);
  const maxVal = Math.max(...allValues, 1);
  const minVal = Math.min(...allValues, 0);
  const range = maxVal - minVal || 1;

  const chartPadding = { top: 8, right: 8, bottom: 0, left: 0 };
  const chartW = width - chartPadding.left - chartPadding.right;
  const chartH = height - chartPadding.top - chartPadding.bottom;

  const legendItems = series.map((s, i) => ({
    label: s.name,
    color: s.color || CHART_COLORS[i % CHART_COLORS.length],
  }));

  const getY = (val: number) =>
    chartH - ((val - minVal) / range) * chartH + chartPadding.top;

  const getX = (idx: number, total: number) =>
    chartPadding.left + (idx / Math.max(total - 1, 1)) * chartW;

  return (
    <div className={`ds-line-bar-chart ${className}`.trim()}>
      {legend === 'top' && <ChartLegend items={legendItems} orientation="horizontal" />}

      <div className="ds-line-bar-chart__wrapper">
        {showAxisLabels && yLabels.length > 0 && (
          <div
            className="ds-line-bar-chart__y-axis"
            style={{
              height,
              paddingTop: chartPadding.top,
              paddingBottom: chartPadding.bottom,
            }}
          >
            {[...yLabels].reverse().map((label, i) => (
              <span key={i} className="ds-line-bar-chart__y-label">{label}</span>
            ))}
          </div>
        )}

        <div className="ds-line-bar-chart__canvas-wrapper">
          <svg
            className="ds-line-bar-chart__svg"
            viewBox={`0 0 ${width} ${height}`}
            preserveAspectRatio="none"
            width="100%"
            height={height}
          >
            {/* Grid lines */}
            {yLabels.map((_, i) => {
              const y = chartPadding.top + (i / Math.max(yLabels.length - 1, 1)) * chartH;
              return (
                <line
                  key={`grid-${i}`}
                  x1={chartPadding.left}
                  y1={y}
                  x2={width - chartPadding.right}
                  y2={y}
                  className="ds-line-bar-chart__grid-line"
                />
              );
            })}

            {chartStyle === 'line' &&
              series.map((s, si) => {
                const color = s.color || CHART_COLORS[si % CHART_COLORS.length];
                const points = s.data.map((v, i) => `${getX(i, s.data.length)},${getY(v)}`).join(' ');
                return (
                  <polyline
                    key={si}
                    points={points}
                    fill="none"
                    stroke={color}
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                );
              })}

            {chartStyle === 'bar' &&
              series.map((s, si) => {
                const color = s.color || CHART_COLORS[si % CHART_COLORS.length];
                const barGroupWidth = chartW / s.data.length;
                const barWidth = barGroupWidth / (series.length + 1);
                return s.data.map((v, i) => {
                  const barH = ((v - minVal) / range) * chartH;
                  const x = getX(i, s.data.length) - barGroupWidth / 2 + si * barWidth + barWidth * 0.25;
                  const y = chartH + chartPadding.top - barH;
                  return (
                    <rect
                      key={`${si}-${i}`}
                      x={x}
                      y={y}
                      width={barWidth * 0.75}
                      height={barH}
                      rx={2}
                      fill={color}
                    />
                  );
                });
              })}
          </svg>

          {showAxisLabels && xLabels.length > 0 && (
            <div className="ds-line-bar-chart__x-axis">
              {xLabels.map((label, i) => (
                <span key={i} className="ds-line-bar-chart__x-label">{label}</span>
              ))}
            </div>
          )}
        </div>

        {legend === 'right' && <ChartLegend items={legendItems} orientation="vertical" />}
      </div>
    </div>
  );
};

LineBarChart.displayName = 'LineBarChart';
export { LineBarChart };
