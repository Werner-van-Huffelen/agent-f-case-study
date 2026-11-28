import type { ReactNode } from 'react';

/* ---- Table Header (1221:107933 + 1221:106788) ---- */
export type TableSize = 'sm' | 'md';
export type TableSortDirection = 'none' | 'asc' | 'desc' | 'selector';

export interface TableColumn {
  key: string;
  label: string;
  sortable?: boolean;
  sortDirection?: TableSortDirection;
  helpIcon?: boolean;
  width?: number | string;
  align?: 'left' | 'center' | 'right';
  render?: (value: unknown, row: TableRow) => ReactNode;
}

/* ---- Table Cell (1222:107305) ---- */
export type TableCellType =
  | 'text' | 'avatar' | 'file-type-icon' | 'payment-method'
  | 'badge' | 'badges-multiple' | 'trend-positive' | 'trend-negative'
  | 'avatar-group' | 'select-dropdown' | 'progress-bar' | 'star-ratings'
  | 'action-buttons' | 'action-icons' | 'action-dropdown-icon';

/* ---- Table Cell Lead Action (9400:570197) ---- */
export type TableLeadActionType = 'checkbox' | 'radio' | 'toggle';

/* ---- Table Row ---- */
export interface TableRow {
  key: string;
  [columnKey: string]: unknown;
}

/* ---- Dividers Style ---- */
export type TableDividers = 'divider-line' | 'alternating-fills';

/* ---- Table (1227:110587) ---- */
export interface TableProps {
  /** Column definitions */
  columns: TableColumn[];
  /** Row data */
  rows: TableRow[];
  /** Size variant */
  size?: TableSize;
  /** Divider style */
  dividers?: TableDividers;
  /** Show row selection checkboxes */
  selectable?: boolean;
  /** Lead action type (checkbox/radio/toggle) */
  leadActionType?: TableLeadActionType;
  /** Currently selected row keys */
  selectedRows?: string[];
  /** Callback when row selection changes */
  onSelectionChange?: (keys: string[]) => void;
  /** Sort callback */
  onSort?: (columnKey: string, direction: TableSortDirection) => void;
  /** A click anywhere on a row, outside its own controls (decision 240). */
  onRowClick?: (row: TableRow) => void;
  /** Additional CSS class */
  className?: string;
}
