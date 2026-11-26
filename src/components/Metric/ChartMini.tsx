import React, { useId, useState, useEffect } from 'react';
import type { ChartMiniProps } from './Metric.types';

const ChartMini: React.FC<ChartMiniProps> = ({
  trend = 'positive',
  data = [],
  showBackground = true,
  showMarkers = true,
  className = '',
}) => {
  if (data.length === 0) return null;

  const uid = useId().replace(/:/g, '');
  const [animKey, setAnimKey] = useState(0);

  // Bump key on data change to re-trigger CSS animation
  useEffect(() => {
    setAnimKey((k) => k + 1);
  }, [data]);

  const width = 248;
  const height = 56;
  const paddingY = 4;
  const minVal = Math.min(...data);
  const maxVal = Math.max(...data);
  const range = maxVal - minVal || 1;

  const points = data.map((v, i) => ({
    x: (i / (data.length - 1)) * width,
    y: paddingY + (1 - (v - minVal) / range) * (height - paddingY * 2),
  }));

  const linePath = `M ${points.map((p) => `${p.x},${p.y}`).join(' L ')}`;
  const lastPoint = points[points.length - 1];
  const strokeColor = trend === 'positive' ? 'rgb(6, 148, 84)' : 'rgb(217, 44, 32)';
  const gradientId = `chart-gradient-${uid}`;

  const areaPath = `M ${points[0].x},${points[0].y} ${points.map((p) => `L ${p.x},${p.y}`).join(' ')} L ${lastPoint.x},${height} L ${points[0].x},${height} Z`;

  return (
    <svg
      key={animKey}
      className={`ds-chart-mini ds-chart-mini--${trend} ${className}`.trim()}
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop
            offset="0%"
            stopColor={trend === 'positive' ? 'rgb(6, 148, 84)' : 'rgb(217, 44, 32)'}
            stopOpacity="0.16"
          />
          <stop
            offset="100%"
            stopColor={trend === 'positive' ? 'rgb(6, 148, 84)' : 'rgb(217, 44, 32)'}
            stopOpacity="0"
          />
        </linearGradient>
        <clipPath id={`clip-reveal-${uid}`}>
          <rect x="0" y="0" width={width} height={height} className="ds-chart-mini__clip-rect" />
        </clipPath>
      </defs>
      <g clipPath={`url(#clip-reveal-${uid})`}>
        {showBackground && (
          <path
            d={areaPath}
            fill={`url(#${gradientId})`}
            className="ds-chart-mini__area"
          />
        )}
        <path
          d={linePath}
          fill="none"
          stroke={strokeColor}
          strokeWidth="1.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>
      {showMarkers && lastPoint && (
        <g className="ds-chart-mini__marker">
          <circle cx={lastPoint.x} cy={lastPoint.y} r="4" fill="white" stroke={strokeColor} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          <circle cx={lastPoint.x} cy={lastPoint.y} r="2" fill={strokeColor} />
        </g>
      )}
    </svg>
  );
};

ChartMini.displayName = 'ChartMini';
export { ChartMini };
