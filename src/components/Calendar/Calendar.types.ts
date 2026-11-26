import type { ReactNode } from 'react';

/* ---- Event colors (from _Calendar event) ---- */
export type CalendarEventColor = 'gray' | 'brand' | 'green' | 'blue' | 'indigo' | 'purple' | 'pink' | 'orange' | 'yellow';

/* ---- Calendar views ---- */
export type CalendarViewType = 'month' | 'week' | 'day';

/* ---- Calendar Event ---- */
export interface CalendarEvent {
  id: string;
  title: string;
  time?: string;
  date: Date;
  /** Duration in minutes (for day/week view) */
  duration?: number;
  color?: CalendarEventColor;
  /** Dot indicator instead of background (mobile month view) */
  dot?: boolean;
}

/* ---- Calendar Column Header (7997:11141) ---- */
export type CalendarColumnHeaderType = 'default' | 'selected' | 'today';

/* ---- Calendar Cell Date (7991:56363) ---- */
export type CalendarCellDateType = 'default' | 'selected' | 'today';

/* ---- Calendar Header (7991:53152) ---- */
export interface CalendarHeaderProps {
  title: string;
  supportingText?: string;
  badge?: ReactNode;
  currentView?: CalendarViewType;
  onViewChange?: (view: CalendarViewType) => void;
  onPrev?: () => void;
  onNext?: () => void;
  onToday?: () => void;
  className?: string;
}

/* ---- Month Cell (7991:104484) ---- */
export interface CalendarMonthCellProps {
  date: Date;
  events?: CalendarEvent[];
  disabled?: boolean;
  isToday?: boolean;
  isSelected?: boolean;
  onClick?: (date: Date) => void;
  onEventClick?: (event: CalendarEvent) => void;
}

/* ---- Day/Week Cell (7996:12741) ---- */
export interface CalendarTimeCellProps {
  hour: number;
  events?: CalendarEvent[];
  onEventClick?: (event: CalendarEvent) => void;
  onSlotClick?: (date: Date, hour: number) => void;
}

/* ---- Full Calendar (8022:24550) ---- */
export interface FullCalendarProps {
  /** Calendar view type */
  view?: CalendarViewType;
  /** Events to display */
  events?: CalendarEvent[];
  /** Currently viewed date/month */
  currentDate?: Date;
  /** Selected date */
  selectedDate?: Date | null;
  /** Callback when date is selected */
  onDateSelect?: (date: Date) => void;
  /** Callback when view changes */
  onViewChange?: (view: CalendarViewType) => void;
  /** Callback when navigation changes month/week */
  onNavigate?: (date: Date) => void;
  /** Callback when an event is clicked */
  onEventClick?: (event: CalendarEvent) => void;
  /** Callback when empty slot is clicked */
  onSlotClick?: (date: Date, hour?: number) => void;
  /** Map event colors to display labels for month view summary badges */
  colorLabels?: Partial<Record<CalendarEventColor, string>>;
  /** Additional CSS class */
  className?: string;
}
