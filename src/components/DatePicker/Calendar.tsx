import React, { useMemo, useCallback } from 'react';

export type CalendarAvailability = 'available' | 'partial' | 'unavailable';

interface CalendarProps {
  viewMonth: Date;
  selectedDate?: Date | null;
  startDate?: Date | null;
  endDate?: Date | null;
  onSelect?: (date: Date) => void;
  onMonthChange?: (date: Date) => void;
  /** Map of date string (YYYY-MM-DD) to availability status */
  availability?: Record<string, CalendarAvailability>;
}

const DAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isToday(d: Date) {
  return isSameDay(d, new Date());
}

function isInRange(d: Date, start: Date | null, end: Date | null) {
  if (!start || !end) return false;
  return d >= start && d <= end;
}

function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const Calendar: React.FC<CalendarProps> = ({
  viewMonth,
  selectedDate,
  startDate,
  endDate,
  onSelect,
  onMonthChange,
  availability,
}) => {
  const year = viewMonth.getFullYear();
  const month = viewMonth.getMonth();

  const weeks = useMemo(() => {
    const firstDaySun = new Date(year, month, 1).getDay();
    const firstDay = (firstDaySun + 6) % 7; // Monday = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();
    const result: { date: Date; currentMonth: boolean }[][] = [];
    let week: { date: Date; currentMonth: boolean }[] = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      week.push({ date: new Date(year, month - 1, daysInPrev - i), currentMonth: false });
    }
    for (let d = 1; d <= daysInMonth; d++) {
      week.push({ date: new Date(year, month, d), currentMonth: true });
      if (week.length === 7) { result.push(week); week = []; }
    }
    let nextDay = 1;
    while (week.length > 0 && week.length < 7) {
      week.push({ date: new Date(year, month + 1, nextDay++), currentMonth: false });
    }
    if (week.length) result.push(week);
    while (result.length < 6) {
      const w: { date: Date; currentMonth: boolean }[] = [];
      for (let i = 0; i < 7; i++) {
        w.push({ date: new Date(year, month + 1, nextDay++), currentMonth: false });
      }
      result.push(w);
    }
    return result;
  }, [year, month]);

  const prevMonth = useCallback(() => {
    onMonthChange?.(new Date(year, month - 1, 1));
  }, [year, month, onMonthChange]);

  const nextMonth = useCallback(() => {
    onMonthChange?.(new Date(year, month + 1, 1));
  }, [year, month, onMonthChange]);

  const monthName = viewMonth.toLocaleString('default', { month: 'long', year: 'numeric' });

  return (
    <div className="ds-calendar">
      <div className="ds-calendar__header">
        <button type="button" className="ds-calendar__nav-btn" onClick={prevMonth} aria-label="Previous month">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12.5 15L7.5 10L12.5 5" />
          </svg>
        </button>
        <span className="ds-calendar__month-label">{monthName}</span>
        <button type="button" className="ds-calendar__nav-btn" onClick={nextMonth} aria-label="Next month">
          <svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.67" strokeLinecap="round" strokeLinejoin="round">
            <path d="M7.5 5L12.5 10L7.5 15" />
          </svg>
        </button>
      </div>

      <div className="ds-calendar__weekdays">
        {DAYS.map((d) => (
          <span key={d} className="ds-calendar__weekday">{d}</span>
        ))}
      </div>

      <div className="ds-calendar__grid">
        {weeks.map((week, wi) => (
          <div key={wi} className="ds-calendar__week">
            {week.map(({ date, currentMonth }, di) => {
              const selected = selectedDate ? isSameDay(date, selectedDate) : false;
              const rangeActive = isInRange(date, startDate ?? null, endDate ?? null);
              const today = isToday(date);
              const avail = availability?.[toDateKey(date)];

              return (
                <button
                  key={di}
                  type="button"
                  className={[
                    'ds-calendar__cell',
                    !currentMonth ? 'ds-calendar__cell--outside' : '',
                    selected ? 'ds-calendar__cell--selected' : '',
                    rangeActive && !selected ? 'ds-calendar__cell--active' : '',
                    today && !selected ? 'ds-calendar__cell--today' : '',
                  ]
                    .filter(Boolean)
                    .join(' ')}
                  onClick={() => onSelect?.(date)}
                >
                  {date.getDate()}
                  {avail && currentMonth && (
                    <span className={`ds-calendar__avail-dot ds-calendar__avail-dot--${avail}`} />
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
};

Calendar.displayName = 'Calendar';
export { Calendar };
