
/* ---- Shared ---- */
export type ChartBreakpoint = 'desktop' | 'mobile';

export interface ChartSeries {
  name: string;
  data: number[];
  color?: string;
}

export interface ChartLegendItem {
  label: string;
  color: string;
  value?: string | number;
}

/* ---- Legend (1062:47961) ---- */
export type LegendOrientation = 'horizontal' | 'vertical';

export interface ChartLegendProps {
  items: ChartLegendItem[];
  orientation?: LegendOrientation;
  className?: string;
}

/* ---- Chart Marker (8100:193259) ---- */
export type ChartMarkerType = 'line' | 'dash' | 'minimal';

export interface ChartMarkerProps {
  type?: ChartMarkerType;
  x: number;
  height: number;
  className?: string;
}

/* ---- Line and Bar Chart (1062:46989) ---- */
export type ChartStyle = 'line' | 'bar';
export type AxisLabelData = '12-months' | '30-days' | '7-days';

export interface LineBarChartProps {
  /** Chart style */
  chartStyle?: ChartStyle;
  /** Data series */
  series: ChartSeries[];
  /** X-axis labels */
  xLabels?: string[];
  /** Y-axis labels */
  yLabels?: string[];
  /** Show axis labels */
  showAxisLabels?: boolean;
  /** Legend position */
  legend?: 'none' | 'top' | 'right';
  /** Chart width */
  width?: number;
  /** Chart height */
  height?: number;
  /** Additional CSS class */
  className?: string;
}

/* ---- Pie Chart (1084:114) ---- */
export type PieChartSize = 'xxs' | 'xs' | 'sm' | 'md' | 'lg';
export type PieChartHole = 'none' | '25%' | '50%' | '75%';

export interface PieChartProps {
  /** Data slices */
  slices: ChartLegendItem[];
  /** Size variant */
  size?: PieChartSize;
  /** Donut hole percentage */
  hole?: PieChartHole;
  /** Show legend */
  showLegend?: boolean;
  /** Additional CSS class */
  className?: string;
}

/* ---- Activity Gauge (1078:155) ---- */
export type GaugeSize = 'xs' | 'sm' | 'md' | 'lg';

export interface GaugeRing {
  label: string;
  value: number;
  max: number;
  color: string;
}

export interface ActivityGaugeProps {
  /** Size variant */
  size?: GaugeSize;
  /** Up to 3 concentric rings */
  rings: GaugeRing[];
  /** Center number */
  centerValue?: string;
  /** Center label */
  centerLabel?: string;
  /** Legend position */
  legend?: 'none' | 'bottom' | 'right';
  /** Additional CSS class */
  className?: string;
}

/* ---- Radar Chart (1084:7362) ---- */
export interface RadarChartProps {
  /** Axis labels */
  axes: string[];
  /** Data series */
  series: ChartSeries[];
  /** Legend position */
  legend?: 'none' | 'right' | 'bottom';
  /** Additional CSS class */
  className?: string;
}
