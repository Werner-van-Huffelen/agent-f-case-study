import React, { useMemo, useCallback, useState } from 'react';
import type { FullCalendarProps, CalendarEvent } from './Calendar.types';
import { CalendarHeader } from './CalendarHeader';
import { CalendarEventItem } from './CalendarEvent';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
const HOURS = Array.from({ length: 11 }, (_, i) => i + 8);
const HOUR_HEIGHT = 48;
const FIRST_HOUR = 8;

interface PositionedEvent {
  event: CalendarEvent;
  top: number;
  height: number;
  left: number;
  width: number;
}

function getMinutesFromMidnight(d: Date): number {
  return d.getHours() * 60 + d.getMinutes();
}

function eventsOverlap(a: PositionedEvent, b: PositionedEvent): boolean {
  return a.top < b.top + b.height && b.top < a.top + a.height;
}

function layoutEvents(events: CalendarEvent[]): PositionedEvent[] {
  if (events.length === 0) return [];

  const sorted = [...events].sort((a, b) => getMinutesFromMidnight(a.date) - getMinutesFromMidnight(b.date));

  const MIN_EVENT_HEIGHT = 32;

  const positioned: PositionedEvent[] = sorted.map((ev) => {
    const startMin = getMinutesFromMidnight(ev.date) - FIRST_HOUR * 60;
    const duration = ev.duration || 60;
    return {
      event: ev,
      top: (startMin / 60) * HOUR_HEIGHT,
      height: Math.max((duration / 60) * HOUR_HEIGHT, MIN_EVENT_HEIGHT),
      left: 0,
      width: 1,
    };
  });

  // Build overlap groups — connected components of overlapping events
  const visited = new Set<number>();
  const groups: number[][] = [];

  for (let i = 0; i < positioned.length; i++) {
    if (visited.has(i)) continue;
    const group: number[] = [];
    const stack = [i];
    while (stack.length > 0) {
      const idx = stack.pop()!;
      if (visited.has(idx)) continue;
      visited.add(idx);
      group.push(idx);
      for (let j = 0; j < positioned.length; j++) {
        if (!visited.has(j) && eventsOverlap(positioned[idx], positioned[j])) {
          stack.push(j);
        }
      }
    }
    groups.push(group);
  }

  // Layout each group independently
  for (const group of groups) {
    const columns: number[][] = [];
    const groupSorted = group.sort((a, b) => positioned[a].top - positioned[b].top);

    for (const idx of groupSorted) {
      let placed = false;
      for (let ci = 0; ci < columns.length; ci++) {
        const lastIdx = columns[ci][columns[ci].length - 1];
        if (!eventsOverlap(positioned[idx], positioned[lastIdx])) {
          columns[ci].push(idx);
          placed = true;
          break;
        }
      }
      if (!placed) columns.push([idx]);
    }

    const totalCols = columns.length;
    columns.forEach((col, ci) => {
      for (const idx of col) {
        positioned[idx].left = ci / totalCols;
        positioned[idx].width = 1 / totalCols;
      }
    });
  }

  return positioned;
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function isToday(d: Date) { return isSameDay(d, new Date()); }

function formatHour(h: number): string {
  const ampm = h >= 12 ? 'PM' : 'AM';
  const hr = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${hr} ${ampm}`;
}

function getMonthGrid(year: number, month: number): Date[][] {
  const firstDay = new Date(year, month, 1);
  let startDay = firstDay.getDay() - 1;
  if (startDay < 0) startDay = 6;
  const start = new Date(year, month, 1 - startDay);
  const weeks: Date[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: Date[] = [];
    for (let d = 0; d < 5; d++) {
      const date = new Date(start);
      date.setDate(start.getDate() + w * 7 + d);
      week.push(date);
    }
    weeks.push(week);
  }
  return weeks;
}

function getWeekDates(date: Date): Date[] {
  const d = new Date(date);
  const day = d.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return Array.from({ length: 5 }, (_, i) => {
    const dd = new Date(d);
    dd.setDate(d.getDate() + i);
    return dd;
  });
}

const FullCalendar: React.FC<FullCalendarProps> = ({
  view: initialView = 'month',
  events = [],
  currentDate: initialDate,
  selectedDate,
  onDateSelect,
  onViewChange,
  onNavigate,
  onEventClick,
  colorLabels,
  className = '',
}) => {
  const [view, setView] = useState(initialView);
  const [currentDate, setCurrentDate] = useState(initialDate || new Date());

  const handleViewChange = useCallback((v: typeof view) => {
    setView(v);
    onViewChange?.(v);
  }, [onViewChange]);

  const navigate = useCallback((dir: number) => {
    const d = new Date(currentDate);
    if (view === 'month') d.setMonth(d.getMonth() + dir);
    else if (view === 'week') d.setDate(d.getDate() + dir * 7);
    else d.setDate(d.getDate() + dir);
    setCurrentDate(d);
    onNavigate?.(d);
  }, [currentDate, view, onNavigate]);

  const goToday = useCallback(() => {
    const today = new Date();
    setCurrentDate(today);
    onNavigate?.(today);
  }, [onNavigate]);

  const title = view === 'month'
    ? currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })
    : view === 'week'
      ? `Week of ${currentDate.toLocaleDateString('default', { month: 'short', day: 'numeric' })}`
      : currentDate.toLocaleDateString('default', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  const monthGrid = useMemo(() =>
    view === 'month' ? getMonthGrid(currentDate.getFullYear(), currentDate.getMonth()) : [],
  [currentDate, view]);

  const weekDates = useMemo(() =>
    view === 'week' ? getWeekDates(currentDate) : [],
  [currentDate, view]);

  const getEventsForDate = useCallback((date: Date) =>
    events.filter((e) => isSameDay(e.date, date)),
  [events]);

  return (
    <div className={`ds-full-calendar ds-full-calendar--${view} ${className}`.trim()}>
      <CalendarHeader
        title={title}
        currentView={view}
        onViewChange={handleViewChange}
        onPrev={() => navigate(-1)}
        onNext={() => navigate(1)}
        onToday={goToday}
      />

      {/* Month View */}
      {view === 'month' && (
        <div className="ds-full-calendar__month">
          <div className="ds-full-calendar__col-headers">
            {DAYS.map((day) => (
              <div key={day} className="ds-full-calendar__col-header">
                <span className="ds-full-calendar__col-header-text">{day}</span>
              </div>
            ))}
          </div>
          <div className="ds-full-calendar__month-grid">
            {monthGrid.map((week, wi) => (
              <div key={wi} className="ds-full-calendar__month-row">
                {week.map((date, di) => {
                  const isCurrentMonth = date.getMonth() === currentDate.getMonth();
                  const dayEvents = getEventsForDate(date);
                  return (
                    <div
                      key={di}
                      className={[
                        'ds-full-calendar__month-cell',
                        !isCurrentMonth ? 'ds-full-calendar__month-cell--disabled' : '',
                        isToday(date) ? 'ds-full-calendar__month-cell--today' : '',
                      ].filter(Boolean).join(' ')}
                      onClick={() => {
                        onDateSelect?.(date);
                        if (getEventsForDate(date).length > 0) {
                          setCurrentDate(date);
                          setView('day');
                          onNavigate?.(date);
                          onViewChange?.('day');
                        }
                      }}
                    >
                      <span className={`ds-full-calendar__date-num ${isToday(date) ? 'ds-full-calendar__date-num--today' : ''} ${selectedDate && isSameDay(date, selectedDate) ? 'ds-full-calendar__date-num--selected' : ''}`}>
                        {date.getDate()}
                      </span>
                      {dayEvents.length > 0 && (
                        <div className="ds-full-calendar__month-badges">
                          {Object.entries(
                            dayEvents.reduce<Record<string, number>>((acc, e) => {
                              const c = e.color || 'gray';
                              acc[c] = (acc[c] || 0) + 1;
                              return acc;
                            }, {})
                          ).map(([color, count]) => (
                            <span key={color} className={`ds-full-calendar__month-badge ds-full-calendar__month-badge--${color}`}>
                              {count} {colorLabels?.[color as keyof typeof colorLabels] || color}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Week View */}
      {view === 'week' && (
        <div className="ds-full-calendar__time-view">
          <div className="ds-full-calendar__col-headers">
            <div className="ds-full-calendar__time-gutter-header" />
            {weekDates.map((date, i) => (
              <div key={i} className={`ds-full-calendar__col-header ${isToday(date) ? 'ds-full-calendar__col-header--today' : ''}`}>
                <span className="ds-full-calendar__col-header-text">{DAYS[i]}</span>
                <span className={`ds-full-calendar__date-num ${isToday(date) ? 'ds-full-calendar__date-num--today' : ''}`}>
                  {date.getDate()}
                </span>
              </div>
            ))}
          </div>
          <div className="ds-full-calendar__time-positioned">
            <div className="ds-full-calendar__time-grid">
              {HOURS.map((hour) => (
                <div key={hour} className="ds-full-calendar__time-row">
                  <div className="ds-full-calendar__time-label">{formatHour(hour)}</div>
                  {weekDates.map((_, di) => (
                    <div key={di} className="ds-full-calendar__time-cell" />
                  ))}
                </div>
              ))}
            </div>
            <div className="ds-full-calendar__time-columns">
              <div className="ds-full-calendar__time-gutter-spacer" />
              {weekDates.map((date, di) => {
                const dayEvents = getEventsForDate(date);
                const laid = layoutEvents(dayEvents);
                return (
                  <div key={di} className="ds-full-calendar__time-column" style={{ height: HOURS.length * HOUR_HEIGHT }}>
                    {laid.map((pe) => (
                      <div
                        key={pe.event.id}
                        className="ds-full-calendar__positioned-event"
                        style={{
                          top: pe.top,
                          height: pe.height,
                          left: `${pe.left * 100}%`,
                          width: `${pe.width * 100}%`,
                        }}
                      >
                        <CalendarEventItem event={pe.event} variant="day-week" onClick={onEventClick} />
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Day View */}
      {view === 'day' && (() => {
        const dayEvents = getEventsForDate(currentDate);
        const laid = layoutEvents(dayEvents);
        return (
          <div className="ds-full-calendar__time-view ds-full-calendar__time-view--day">
            <div className="ds-full-calendar__time-positioned">
              <div className="ds-full-calendar__time-grid">
                {HOURS.map((hour) => (
                  <div key={hour} className="ds-full-calendar__time-row">
                    <div className="ds-full-calendar__time-label">{formatHour(hour)}</div>
                    <div className="ds-full-calendar__time-cell ds-full-calendar__time-cell--day" />
                  </div>
                ))}
              </div>
              <div className="ds-full-calendar__time-columns">
                <div className="ds-full-calendar__time-gutter-spacer" />
                <div className="ds-full-calendar__time-column" style={{ height: HOURS.length * HOUR_HEIGHT }}>
                  {laid.map((pe) => (
                    <div
                      key={pe.event.id}
                      className="ds-full-calendar__positioned-event"
                      style={{
                        top: pe.top,
                        height: pe.height,
                        left: `${pe.left * 100}%`,
                        width: `${pe.width * 100}%`,
                      }}
                    >
                      <CalendarEventItem event={pe.event} variant="day-week" onClick={onEventClick} />
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

FullCalendar.displayName = 'FullCalendar';
export { FullCalendar };
export default FullCalendar;
