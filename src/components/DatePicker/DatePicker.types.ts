
/* ---- Calendar Cell (7365:57922) ---- */
export type CalendarCellType = 'default' | 'active' | 'selected' | 'today';
export type CalendarCellState = 'default' | 'hover' | 'disabled';

/* ---- Date Picker List Item (1150:62) ---- */
export interface DatePickerPresetRange {
  key: string;
  label: string;
}

/* ---- Date Picker Dropdown Trigger (1150:16803) ---- */
export type DatePickerType = 'single-date' | 'dual-dates';

/* ---- Date Picker Menu (1150:1925) ---- */
export interface DatePickerMenuProps {
  /** Single or dual date mode */
  type?: DatePickerType;
  /** Pre-set range options */
  presetRanges?: DatePickerPresetRange[];
  /** Show pre-set ranges panel */
  showPresets?: boolean;
  /** Show actions footer (Apply / Cancel) */
  showActions?: boolean;
  /** Currently selected date */
  selectedDate?: Date | null;
  /** Range start date (for dual mode) */
  startDate?: Date | null;
  /** Range end date (for dual mode) */
  endDate?: Date | null;
  /** Month being viewed */
  viewMonth?: Date;
  /** Callback when a date is selected */
  onSelect?: (date: Date) => void;
  /** Callback for preset range selection */
  onPresetSelect?: (key: string) => void;
  /** Apply callback */
  onApply?: () => void;
  /** Cancel callback */
  onCancel?: () => void;
  /** Additional CSS class */
  className?: string;
}

/* ---- Full Date Picker (combines trigger + menu) ---- */
export interface DatePickerProps {
  /** Single or dual date mode */
  type?: DatePickerType;
  /** Placeholder text */
  placeholder?: string;
  /** Currently selected date(s) */
  value?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
  /** Callback on date change */
  onChange?: (date: Date) => void;
  onRangeChange?: (start: Date | null, end: Date | null) => void;
  /** Pre-set range options */
  presetRanges?: DatePickerPresetRange[];
  /** Show pre-set ranges */
  showPresets?: boolean;
  /** Show actions footer */
  showActions?: boolean;
  /** Disabled state */
  disabled?: boolean;
  /** Additional CSS class */
  className?: string;
}

/* ---- Date Picker Modal (1547:269867) ---- */
export interface DatePickerModalProps extends DatePickerMenuProps {
  /** Whether the modal is open */
  open?: boolean;
  /** Callback to close */
  onClose?: () => void;
}
