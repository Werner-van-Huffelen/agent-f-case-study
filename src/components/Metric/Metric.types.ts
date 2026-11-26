import type { ReactNode } from 'react';

/* ---- Change Indicator (1563:260319) ---- */
export type ChangeType = '01' | '02' | '03';
export type ChangeTrend = 'positive' | 'negative';

export interface ChangeIndicatorProps {
  /** Display type: 01=text+arrow, 02=icon+text, 03=badge */
  type?: ChangeType;
  /** Trend direction */
  trend?: ChangeTrend;
  /** Percentage or value text */
  value: string;
  /** Custom icon (overrides the default arrow glyph) */
  icon?: ReactNode;
  /** Additional CSS class */
  className?: string;
}

/* ---- Chart Mini (1561:265493) ---- */
export type ChartMiniType =
  | 'realistic-01' | 'realistic-02' | 'realistic-03'
  | 'wavy-01' | 'wavy-02' | 'wavy-03' | 'wavy-04' | 'wavy-05' | 'wavy-06' | 'wavy-07'
  | 'straight' | 'layers';

export interface ChartMiniProps {
  /** Trend direction controls color */
  trend?: ChangeTrend;
  /** SVG path data for the sparkline */
  data?: number[];
  /** Show background gradient */
  showBackground?: boolean;
  /** Show data point markers */
  showMarkers?: boolean;
  /** Additional CSS class */
  className?: string;
}

/* ---- Metric Item (1560:266217) ---- */
export type MetricType =
  | 'simple'
  | 'icon-01' | 'icon-02' | 'icon-03' | 'icon-04'
  | 'chart-01' | 'chart-02' | 'chart-03' | 'chart-04';

export interface MetricItemProps {
  /** Metric type layout */
  type?: MetricType;
  /** Metric label/title */
  label: string;
  /** Main number value */
  value: string;
  /** Optional unit suffix shown inline at text-sm size (e.g. "Tage", "kWh") */
  unit?: string;
  /** Change indicator props */
  change?: {
    value: string;
    trend: ChangeTrend;
    type?: ChangeType;
    icon?: ReactNode;
    comparisonText?: string;
  };
  /** Featured icon (for icon types) */
  icon?: ReactNode;
  /** Chart data (for chart types) */
  chartData?: number[];
  /** Show chart data point markers */
  showMarkers?: boolean;
  /** Show dropdown menu icon */
  showDropdown?: boolean;
  /** Dropdown click handler */
  onDropdownClick?: () => void;
  /** Show actions footer */
  showActions?: boolean;
  /** Actions content */
  actions?: ReactNode;
  /** Additional CSS class */
  className?: string;
}
